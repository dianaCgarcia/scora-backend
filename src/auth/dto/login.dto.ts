import { IsNotEmpty, IsString } from 'class-validator';

export class LoginDto {
  @IsString()
  @IsNotEmpty()
  credential!: string; //email o nombreUsuario

  @IsString()
  @IsNotEmpty()
  password!: string;
}