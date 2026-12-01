import { Injectable } from "@nestjs/common";
import * as argon2 from "argon2";

/** Hash y verificación de contraseñas con Argon2id (ADR 007). */
@Injectable()
export class PasswordService {
  hash(password: string): Promise<string> {
    return argon2.hash(password, { type: argon2.argon2id });
  }

  verify(hash: string, password: string): Promise<boolean> {
    return argon2.verify(hash, password).catch(() => false);
  }
}
