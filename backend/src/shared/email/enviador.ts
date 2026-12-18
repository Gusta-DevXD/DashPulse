import nodemailer from "nodemailer";
import { env } from "../../config/env.js";

export interface Email {
  para: string;
  assunto: string;
  texto: string;
}

// Interface própria: os testes entram com um enviador de mentira
export interface EnviadorEmail {
  enviar(email: Email): Promise<void>;
}

export function criarEnviadorEmail(): EnviadorEmail {
  // Desenvolvimento sem SMTP (o env.ts não deixa chegar aqui em produção)
  if (!env.SMTP_HOST) {
    return {
      async enviar({ para, assunto, texto }) {
        console.log(`\n--- E-mail para ${para}: ${assunto} ---\n${texto}\n---\n`);
      },
    };
  }

  const transporte = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465, // 465 já começa criptografado
    requireTLS: env.SMTP_PORT !== 465, // nas outras portas, exige o STARTTLS
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS ?? "" } } : {}),
  });

  return {
    async enviar({ para, assunto, texto }) {
      await transporte.sendMail({ from: env.EMAIL_REMETENTE!, to: para, subject: assunto, text: texto });
    },
  };
}
