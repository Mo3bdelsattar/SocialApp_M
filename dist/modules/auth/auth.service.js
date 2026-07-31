"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authService = void 0;
const common_1 = require("../../common");
const DB_1 = require("../../DB");
const user_repository_1 = require("./../../DB/models/user/user.repository");
const OTP_TTL_SECONDS = 3 * 60;
const PENDING_SIGNUP_TTL_SECONDS = 3 * 24 * 60 * 60;
const ACCESS_TOKEN_TTL_SECONDS = 60 * 60;
const REFRESH_TOKEN_TTL_SECONDS = 365 * 24 * 60 * 60;
const MAX_FAILED_LOGINS = 5;
const LOGIN_LOCK_MS = 5 * 60 * 1000;
const REFRESH_TOKEN_SECRET = "klashweiufyiewoyf6465f4wefjuwegfiugwfguiowegf";
class AuthService {
    userRepo;
    constructor() {
        this.userRepo = new user_repository_1.UserRepository();
    }
    async signUp(signUpDTO) {
        const { email, phone } = signUpDTO;
        const user = await this.userRepo.getOne({ email });
        if (user)
            throw new common_1.ConflictException("user already exists");
        const pendingUser = {
            ...signUpDTO,
            password: await (0, common_1.hash)(signUpDTO.password),
            phone: phone ? (0, common_1.encrypt)(phone) : phone,
        };
        const otp = await this.sendOtpEmail(email, "confirm Email", "Your otp to verify account");
        await (0, DB_1.setIntoCache)(`${email}:otp`, otp, OTP_TTL_SECONDS);
        await (0, DB_1.setIntoCache)(email, JSON.stringify(pendingUser), PENDING_SIGNUP_TTL_SECONDS);
    }
    async login(loginDTO) {
        const { email, password } = loginDTO;
        const user = await this.userRepo.getOne({ email });
        if (!user)
            throw new common_1.NotFoundException("user not found");
        await this.ensureAccountIsNotLocked(user);
        const passwordMatches = await (0, common_1.compare)(password, user.password);
        if (!passwordMatches) {
            await this.recordFailedLogin(user);
            throw new common_1.NotFoundException("invalid credentials");
        }
        await this.removeBlockedTokenIfPresent(email);
        const tokens = (0, common_1.generateTokes)({ sub: user._id });
        await this.cacheTokens(email, tokens.accessToken, tokens.refreshToken);
        await this.trackFcmToken(user._id.toString(), loginDTO.FCM);
        return tokens;
    }
    async refreshToken(headers, email) {
        const payLoad = (0, common_1.verifyToken)(headers, REFRESH_TOKEN_SECRET);
        delete payLoad.iat;
        delete payLoad.exp;
        const { accessToken, refreshToken } = (0, common_1.generateTokes)({ sub: payLoad.sub });
        await this.cacheTokens(email, accessToken, refreshToken);
        return { accessToken, refreshToken };
    }
    async verifyAccount(verifyAccountDTO) {
        const pendingUser = await (0, DB_1.getFromCache)(verifyAccountDTO.email);
        if (!pendingUser)
            throw new common_1.NotFoundException("user not found");
        const otp = await (0, DB_1.getFromCache)(`${verifyAccountDTO.email}:otp`);
        if (!otp)
            throw new common_1.BadRequestException("otp expired !");
        if (otp != verifyAccountDTO.otp)
            throw new common_1.BadRequestException("invalid otp");
        await this.userRepo.create(JSON.parse(pendingUser));
        await (0, DB_1.deleteFromCache)(`${verifyAccountDTO.email}:otp`);
        await (0, DB_1.deleteFromCache)(verifyAccountDTO.email);
    }
    async sendOtp(email) {
        const userExistsInDb = await this.userRepo.getOne({ email });
        const pendingUser = await (0, DB_1.getFromCache)(email);
        if (!pendingUser && !userExistsInDb)
            throw new common_1.NotFoundException("user not found, go signup");
        const currentOtp = await (0, DB_1.getFromCache)(`${email}:otp`);
        if (currentOtp)
            throw new common_1.BadRequestException("OTP still valid!");
        const otp = await this.sendOtpEmail(email, "re-sent otp", "Your \n            otp");
        await (0, DB_1.setIntoCache)(`${email}:otp`, otp, OTP_TTL_SECONDS);
    }
    async resetPassword(resetPasswordDTO, email, tokePayload) {
        const user = await this.userRepo.getOne({ email: resetPasswordDTO.email });
        if (!user)
            throw new common_1.NotFoundException("user not found");
        const otp = await (0, DB_1.getFromCache)(`${resetPasswordDTO.email}:otp`);
        if (otp != resetPasswordDTO.otp)
            throw new common_1.BadRequestException("invalid otp");
        const password = await (0, common_1.hash)(resetPasswordDTO.password);
        await (0, DB_1.setIntoCache)(`${email}:blockedToken`, tokePayload.jti, tokePayload.exp * 1000);
        await this.userRepo.update({ email: resetPasswordDTO.email }, { password });
    }
    async changePassword(changePasswordDTO, userId, email, tokePayload) {
        const user = await this.userRepo.getOne({ _id: userId });
        const passwordMatches = await (0, common_1.compare)(changePasswordDTO.oldPassword, user?.password);
        if (!passwordMatches)
            throw new common_1.BadRequestException("old password is incorrect");
        const password = await (0, common_1.hash)(changePasswordDTO.newPassword);
        await (0, DB_1.setIntoCache)(`${email}:blockedToken`, tokePayload.jti, tokePayload.exp * 1000);
        await this.userRepo.update({ _id: userId }, { password });
    }
    async logOutFromAllDevices(userId) {
        return this.userRepo.update({ _id: userId }, { credentialsUpdatedAt: Date.now() });
    }
    async logOut(tokenPayload, email, FCM, userId) {
        await (0, DB_1.setIntoCache)(`${email}:blockedToken`, tokenPayload.jti, tokenPayload.exp * 1000);
        await (0, DB_1.rmSet)(`${userId}:FCM`, FCM);
    }
    async ensureAccountIsNotLocked(user) {
        if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
            throw new common_1.BadRequestException("too many attempts, try after 5 minutes");
        }
        if (user.lockUntil && user.lockUntil.getTime() <= Date.now()) {
            user.numberOfTries = 0;
            user.lockUntil = null;
            await user.save();
        }
    }
    async recordFailedLogin(user) {
        user.numberOfTries = user.numberOfTries + 1;
        if (user.numberOfTries >= MAX_FAILED_LOGINS) {
            user.lockUntil = new Date(Date.now() + LOGIN_LOCK_MS);
            await user.save();
            throw new common_1.BadRequestException("too many attempts, try after 5 minutes");
        }
        await user.save();
    }
    async removeBlockedTokenIfPresent(email) {
        const blockedToken = await (0, DB_1.getFromCache)(`${email}:blockedToken`);
        if (blockedToken) {
            await (0, DB_1.deleteFromCache)(`${email}:blockedToken`);
        }
    }
    cacheTokens(email, accessToken, refreshToken) {
        return Promise.all([
            (0, DB_1.setIntoCache)(`${email}:accessToken`, accessToken, ACCESS_TOKEN_TTL_SECONDS),
            (0, DB_1.setIntoCache)(`${email}:refreshToken`, refreshToken, REFRESH_TOKEN_TTL_SECONDS),
        ]);
    }
    async trackFcmToken(userId, token) {
        if (token) {
            await (0, DB_1.addToSet)(`${userId}:FCM`, token);
        }
    }
    async sendOtpEmail(to, subject, label) {
        const otp = (0, common_1.generateOTP)();
        await (0, common_1.sendEmail)({ to, subject, html: `<p>${label} ${otp}</p>` });
        return otp;
    }
}
exports.authService = new AuthService();
