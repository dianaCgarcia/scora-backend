import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Language, Prisma } from '@prisma/client';

// Datos del usuario que se pueden devolver en una respuesta. Nunca incluye password.
export const PUBLIC_USER_SELECT = {
  id: true,
  email: true,
  username: true,
  language: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

interface CreateUserInput {
  email?: string;
  username?: string;
  password: string;
  language?: Language;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findPublicById(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      select: PUBLIC_USER_SELECT,
    });
  }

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
      select: PUBLIC_USER_SELECT,
    });
  }
}