import { createParamDecorator, ExecutionContext, UnauthorizedException } from '@nestjs/common';

export const GetUserId = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest();

    // El JwtStrategy inyecta { id, email } en request.user (ver jwt.strategy.ts).
    const user = request.user;

    if (!user || !user.id) {
      throw new UnauthorizedException(
        'No se encontró el usuario en la petición. Asegúrate de usar el JwtAuthGuard.',
      );
    }

    return user.id;
  },
);
