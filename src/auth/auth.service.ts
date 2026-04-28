import { Injectable, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { UsersService } from '../users/users.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { LoginDto } from './dto/login.dto';
import { Language } from '@prisma/client';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwt: JwtService,
  ) {}

  async register(dto: { email?: string; username?: string; password: string, language?: Language }) {
    if (!dto.email && !dto.username) {
      throw new BadRequestException('Email or username is required');
    }

    if (dto.email) {
      const emailExists = await this.usersService.findByEmail(dto.email);
      if (emailExists) {
        throw new BadRequestException('Email already registered');
      }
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

    return { user };
  }

  async login(dto: LoginDto) {
  const { credential, password } = dto;

  // Buscar por email O nombreUsuario
  const user = await this.usersService.findByEmailOrUsername(credential);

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

  const payload = { sub: user.id, email: user.email };
  const token = await this.jwt.signAsync(payload);

  return { token };
  }
}