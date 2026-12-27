import { Injectable, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { UsersService } from '../users/users.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwt: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const emailExists = await this.usersService.findByEmail(dto.email);
    if (emailExists) {
      throw new BadRequestException('Email already registered');
    }

    if (dto.username) {
      const usernameExists = await this.usersService.findByUsername(dto.username);
      if (usernameExists) {
        throw new BadRequestException('Username already registered');
      }
    }

    const salt = await bcrypt.genSalt(10);
    const password = await bcrypt.hash(dto.password, salt);

    const user = await this.usersService.createUser({
      email: dto.email,
      username: dto.username,
      password,
      language: dto.language
    });

    return { token: await this.signToken(user), user };
  }

  async login(dto: LoginDto) {
  const { email, password } = dto;

  const user = await this.usersService.findByEmail(email);

  if (!user) {
    throw new UnauthorizedException('Credenciales inválidas');
  }

  if (!user.password) {
    throw new UnauthorizedException('Credenciales inválidas');
  }

  const passwordMatch = await bcrypt.compare(password, user.password);

  if (!passwordMatch) {
    throw new UnauthorizedException('Credenciales inválidas');
  }

  return {
    token: await this.signToken(user),
    user: await this.usersService.findPublicById(user.id),
  };
  }

  private signToken(user: { id: string; email: string | null }) {
    return this.jwt.signAsync({ sub: user.id, email: user.email });
  }
}