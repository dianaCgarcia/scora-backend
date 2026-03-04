import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Language } from '@prisma/client';

interface CreateUserInput {
  email?: string;
  username?: string;
  password: string;
  language?: Language;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email },
    });
  }

  findByUsername(username: string) {
    return this.prisma.user.findUnique({
      where: { username },
    });
  }

  findByEmailOrUsername(credential: string) {
    return this.prisma.user.findFirst({
      where: {
        OR: [{ email: credential }, { username: credential }],
      },
    });
  }

  async createUser(data: CreateUserInput) {
    const { email, username, password, language } = data;

    if (!email && !username) {
      throw new BadRequestException(
        'User must have at least an email or a username',
      );
    }

    if (email) {
      const existingByEmail = await this.findByEmail(email);
      if (existingByEmail) {
        throw new BadRequestException('Email already in use');
      }
    }

    if (username) {
      const existingByUsername = await this.findByUsername(username);
      if (existingByUsername) {
        throw new BadRequestException('Username already in use');
      }
    }

    return this.prisma.user.create({
      data: {
        email,
        username,
        password,
        language: language ?? Language.EN,
      },
    });
  }
}