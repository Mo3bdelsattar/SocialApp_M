import { Types } from 'mongoose';
import { BadRequestException, compare, ConflictException, encrypt, generateOTP, generateTokes, hash, NotFoundException, sendEmail, verifyToken } from '../../common';
import { addToSet, deleteFromCache, getFromCache, rmSet, setIntoCache } from '../../DB';
import { UserRepository } from './../../DB/models/user/user.repository';
import { ChangePasswordDTO, LoginDTO, ResetPasswordDTO, SignUpDTO, VerifyAccountDTO } from './auth.dto';
import { JwtPayload } from 'jsonwebtoken';

const OTP_TTL_SECONDS = 3 * 60;
const PENDING_SIGNUP_TTL_SECONDS = 3 * 24 * 60 * 60;
const ACCESS_TOKEN_TTL_SECONDS = 60 * 60;
const REFRESH_TOKEN_TTL_SECONDS = 365 * 24 * 60 * 60;
const MAX_FAILED_LOGINS = 5;
const LOGIN_LOCK_MS = 5 * 60 * 1000;
const REFRESH_TOKEN_SECRET = "klashweiufyiewoyf6465f4wefjuwegfiugwfguiowegf";

class AuthService {
  private readonly userRepo: UserRepository;

  constructor() {
    this.userRepo = new UserRepository();
  }

  async signUp(signUpDTO: SignUpDTO) {
    const { email, phone } = signUpDTO;
    const user = await this.userRepo.getOne({ email });

    if (user) throw new ConflictException("user already exists");

    const pendingUser = {
      ...signUpDTO,
      password: await hash(signUpDTO.password),
      phone: phone ? encrypt(phone) : phone,
    };

    const otp = await this.sendOtpEmail(email, "confirm Email", "Your otp to verify account");

    await setIntoCache(`${email}:otp`, otp, OTP_TTL_SECONDS);
    await setIntoCache(email, JSON.stringify(pendingUser), PENDING_SIGNUP_TTL_SECONDS);
  }

  async login(loginDTO: LoginDTO) {
    const { email, password } = loginDTO;
    const user = await this.userRepo.getOne({ email });

    if (!user) throw new NotFoundException("user not found");

    await this.ensureAccountIsNotLocked(user);

    const passwordMatches = await compare(password, user.password);

    if (!passwordMatches) {
      await this.recordFailedLogin(user);
      throw new NotFoundException("invalid credentials");
    }

    await this.removeBlockedTokenIfPresent(email);

    const tokens = generateTokes({ sub: user._id as unknown as string });

    await this.cacheTokens(email, tokens.accessToken, tokens.refreshToken);
    await this.trackFcmToken(user._id.toString(), loginDTO.FCM);

    return tokens;
  }

  async refreshToken(headers: string, email: string) {
    const payLoad: JwtPayload = verifyToken(headers, REFRESH_TOKEN_SECRET);

    delete payLoad.iat;
    delete payLoad.exp;

    const { accessToken, refreshToken } = generateTokes({ sub: payLoad.sub });

    await this.cacheTokens(email, accessToken, refreshToken);

    return { accessToken, refreshToken };
  }

  async verifyAccount(verifyAccountDTO: VerifyAccountDTO) {
    const pendingUser = await getFromCache(verifyAccountDTO.email);

    if (!pendingUser) throw new NotFoundException("user not found");

    const otp = await getFromCache(`${verifyAccountDTO.email}:otp`);

    if (!otp) throw new BadRequestException("otp expired !");
    if (otp != verifyAccountDTO.otp) throw new BadRequestException("invalid otp");

    await this.userRepo.create(JSON.parse(pendingUser));
    await deleteFromCache(`${verifyAccountDTO.email}:otp`);
    await deleteFromCache(verifyAccountDTO.email);
  }

  async sendOtp(email: string) {
    const userExistsInDb = await this.userRepo.getOne({ email });
    const pendingUser = await getFromCache(email);

    if (!pendingUser && !userExistsInDb) throw new NotFoundException("user not found, go signup");

    const currentOtp = await getFromCache(`${email}:otp`);

    if (currentOtp) throw new BadRequestException("OTP still valid!");

    const otp = await this.sendOtpEmail(email, "re-sent otp", "Your \n            otp");

    await setIntoCache(`${email}:otp`, otp, OTP_TTL_SECONDS);
  }

  async resetPassword(resetPasswordDTO: ResetPasswordDTO, email: string, tokePayload: JwtPayload) {
    const user = await this.userRepo.getOne({ email: resetPasswordDTO.email });

    if (!user) throw new NotFoundException("user not found");

    const otp = await getFromCache(`${resetPasswordDTO.email}:otp`);

    if (otp != resetPasswordDTO.otp) throw new BadRequestException("invalid otp");

    const password = await hash(resetPasswordDTO.password);

    await setIntoCache(`${email}:blockedToken`, tokePayload.jti as string, (tokePayload.exp as number) * 1000);
    await this.userRepo.update({ email: resetPasswordDTO.email }, { password });
  }

  async changePassword(
    changePasswordDTO: ChangePasswordDTO,
    userId: Types.ObjectId,
    email: string,
    tokePayload: JwtPayload
  ) {
    const user = await this.userRepo.getOne({ _id: userId });
    const passwordMatches = await compare(changePasswordDTO.oldPassword, user?.password as string);

    if (!passwordMatches) throw new BadRequestException("old password is incorrect");

    const password = await hash(changePasswordDTO.newPassword);

    await setIntoCache(`${email}:blockedToken`, tokePayload.jti as string, (tokePayload.exp as number) * 1000);
    await this.userRepo.update({ _id: userId }, { password });
  }

  async logOutFromAllDevices(userId: Types.ObjectId) {
    return this.userRepo.update({ _id: userId }, { credentialsUpdatedAt: Date.now() });
  }

  async logOut(tokenPayload: JwtPayload, email: string, FCM: string, userId: string) {
    await setIntoCache(`${email}:blockedToken`, tokenPayload.jti as string, (tokenPayload.exp as number) * 1000);
    await rmSet(`${userId}:FCM`, FCM);
  }

  private async ensureAccountIsNotLocked(user: any) {
    if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
      throw new BadRequestException("too many attempts, try after 5 minutes");
    }

    if (user.lockUntil && user.lockUntil.getTime() <= Date.now()) {
      user.numberOfTries = 0;
      user.lockUntil = null;
      await user.save();
    }
  }

  private async recordFailedLogin(user: any) {
    user.numberOfTries = (user.numberOfTries as number) + 1;

    if ((user.numberOfTries as number) >= MAX_FAILED_LOGINS) {
      user.lockUntil = new Date(Date.now() + LOGIN_LOCK_MS);
      await user.save();
      throw new BadRequestException("too many attempts, try after 5 minutes");
    }

    await user.save();
  }

  private async removeBlockedTokenIfPresent(email: string) {
    const blockedToken = await getFromCache(`${email}:blockedToken`);

    if (blockedToken) {
      await deleteFromCache(`${email}:blockedToken`);
    }
  }

  private cacheTokens(email: string, accessToken: string, refreshToken: string) {
    return Promise.all([
      setIntoCache(`${email}:accessToken`, accessToken, ACCESS_TOKEN_TTL_SECONDS),
      setIntoCache(`${email}:refreshToken`, refreshToken, REFRESH_TOKEN_TTL_SECONDS),
    ]);
  }

  private async trackFcmToken(userId: string, token?: string) {
    if (token) {
      await addToSet(`${userId}:FCM`, token);
    }
  }

  private async sendOtpEmail(to: string, subject: string, label: string) {
    const otp = generateOTP();

    await sendEmail({ to, subject, html: `<p>${label} ${otp}</p>` });
    return otp;
  }
}

export const authService = new AuthService();
