import { createParamDecorator, ExecutionContext, UnauthorizedException } from '@nestjs/common';

export const GetUserId = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): number => {
    // 1. Cambiamos el contexto a HTTP para acceder al objeto Request
    const request = ctx.switchToHttp().getRequest();
    
    // 2. Extraemos el usuario que el JwtStrategy inyectó en la petición
    const user = request.user;

    // 3. Validación de seguridad: 
    // Si el decorador se usa en una ruta sin @UseGuards(JwtAuthGuard), 
    // el usuario será undefined. Lanzamos un error claro para el desarrollador.
    if (!user || !user.userId) {
      throw new UnauthorizedException('No se encontró el usuario en la petición. Asegúrate de usar el JwtAuthGuard.');
    }

    // 4. Retornamos solo el ID (que es un number)
    return user.userId;
  },
);