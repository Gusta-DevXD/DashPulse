import type { EnviadorEmail } from "../../../shared/email/enviador.js";
import { horasDoLink, type LinkSenha } from "../../auth/providers/link-senha.provider.js";
import type { Usuario } from "../interfaces/usuario.interfaces.js";

// Manda o link: convite para quem nunca criou a senha, redefinição para os demais
export class Convite {
  constructor(
    private readonly links: LinkSenha,
    private readonly email: EnviadorEmail,
  ) {}

  async enviar({ id, email, convitePendente }: Usuario): Promise<void> {
    const horas = horasDoLink(convitePendente);
    const link = await this.links.criar(id, horas);
    const pedido = convitePendente ? "Seu acesso ao DashPulse foi criado. Para criar a sua senha" : "Para criar uma nova senha";
    await this.email.enviar({
      para: email,
      assunto: convitePendente ? "DashPulse: seu acesso" : "DashPulse: redefinição de senha",
      texto: `${pedido}, abra o link abaixo. Ele vale por ${horas} ${horas === 1 ? "hora" : "horas"} e só uma vez.\n\n${link}`,
    });
  }
}
