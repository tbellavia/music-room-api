import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { RegisterAccountUseCase } from 'src/identity/application/use-cases/register-account/register-account.usecase';
import { RegisterAccountDto } from './dto/register-account.dto';
import { SignInDto } from './dto/sign-in.dto';
import { SignInUseCase } from 'src/identity/application/use-cases/sign-in/sign-in.usecase';
import { Public } from 'src/interface/http/decorators/public.decorator';
import { VerifyDto } from './dto/verify.dto';
import { VerifyAccountUseCase } from 'src/identity/application/use-cases/verify/verify-account.usecase';
import { ResendVerificationCodeDto } from './dto/resend-verification-code.dto';
import { ResendVerificationCodeUseCase } from 'src/identity/application/use-cases/resend-verification-code/resend-verification-code.usecase';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { RequestPasswordResetUseCase } from 'src/identity/application/use-cases/request-password-reset/request-password-reset.usecase';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { ResetPasswordUseCase } from 'src/identity/application/use-cases/reset-password/reset-password.usecase';
import { GoogleSignInDto } from './dto/google-sign-in.dto';
import { SignInWithGoogleUseCase } from 'src/identity/application/use-cases/sign-in-with-google/sign-in-with-google.usecase';
import { UserIdParam } from 'src/interface/http/decorators/user-param.decorator';
import { SearchAccountsDto } from 'src/interface/http/dto/search-accounts.dto';
import { ListAccountsUseCase } from 'src/identity/application/use-cases/list-accounts/list-accounts.usecase';
import { GetProfileUseCase } from 'src/identity/application/use-cases/get-profile/get-profile.usecase';

@Controller('identity')
export class IdentityController {
  constructor(
    private readonly registerAccount: RegisterAccountUseCase,
    private readonly signInAccount: SignInUseCase,
    private readonly verifyAccount: VerifyAccountUseCase,
    private readonly resendVerificationCode: ResendVerificationCodeUseCase,
    private readonly requestPasswordReset: RequestPasswordResetUseCase,
    private readonly resetAccountPassword: ResetPasswordUseCase,
    private readonly signInWithGoogle: SignInWithGoogleUseCase,
    private readonly listAccountsUseCase: ListAccountsUseCase,
    private readonly getProfileUseCase: GetProfileUseCase,
  ) {}

  @Public()
  @Post('register')
  async register(@Body() registerAccountDto: RegisterAccountDto) {
    return await this.registerAccount.execute({
      username: registerAccountDto.username,
      password: registerAccountDto.password,
      email: registerAccountDto.email,
    });
  }

  @Public()
  @Post('login')
  async signIn(@Body() signInDto: SignInDto) {
    return await this.signInAccount.execute({
      username: signInDto.username,
      password: signInDto.password,
    });
  }

  // 200 whether the account is created or already exists: the app does the same
  @Public()
  @Post('google')
  @HttpCode(200)
  async googleSignIn(@Body() googleSignInDto: GoogleSignInDto) {
    return await this.signInWithGoogle.execute({
      id_token: googleSignInDto.id_token,
    });
  }

  @Public()
  @Post('verify')
  async verify(@Body() verifyDto: VerifyDto) {
    return await this.verifyAccount.execute({
      username: verifyDto.username,
      otp_code: verifyDto.otp_code,
    });
  }

  @Public()
  @Post('verify/resend')
  async resendCode(@Body() resendDto: ResendVerificationCodeDto) {
    await this.resendVerificationCode.execute({
      username: resendDto.username,
    });
  }

  // 202 whatever the username: the response never tells whether it has an account
  @Public()
  @Post('password/forgot')
  @HttpCode(202)
  async forgotPassword(@Body() forgotPasswordDto: ForgotPasswordDto) {
    await this.requestPasswordReset.execute({
      username: forgotPasswordDto.username,
    });
  }

  @Public()
  @Post('password/reset')
  @HttpCode(204)
  async resetPassword(@Body() resetPasswordDto: ResetPasswordDto) {
    await this.resetAccountPassword.execute({
      username: resetPasswordDto.username,
      otp_code: resetPasswordDto.otp_code,
      new_password: resetPasswordDto.new_password,
    });
  }

  @Get('profile')
  async getProfile(@UserIdParam() accountId: string) {
    return await this.getProfileUseCase.execute({ accountId });
  }

  @Get('accounts')
  async listAccounts(
    @UserIdParam() accountId: string,
    @Query() searchAccountsDto: SearchAccountsDto,
  ) {
    const accounts = await this.listAccountsUseCase.execute({
      excludedAccountId: accountId,
      prefix: searchAccountsDto.prefix,
    });

    return { accounts };
  }
}
