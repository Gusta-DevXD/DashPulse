import { resolve, sep } from "node:path";
import express, { Router } from "express";

// Só carrega coisas da própria origem e não deixa o site ser aberto dentro de outro
const CSP = "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

/**
 * Entrega o build do front-end (frontend/dist) na mesma origem da API.
 * Montar depois das rotas da API e antes do 404.
 */
export function telas(pasta: string): Router {
  const raiz = resolve(pasta);
  const assets = resolve(raiz, "assets") + sep;
  const router = Router();

  router.use((req, res, next) => {
    // Só leitura, e nunca no lugar da API: o 404 dela continua em JSON
    if (!["GET", "HEAD"].includes(req.method) || /^\/(api|saude)(\/|$)/i.test(req.path)) return next("router");
    res.set({ "Content-Security-Policy": CSP, "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer" });
    next();
  });

  router.use(
    express.static(raiz, {
      redirect: false,
      setHeaders(res, arquivo) {
        // Os nomes em assets/ têm hash e mudam a cada build. O resto é conferido sempre,
        // para uma versão nova aparecer na hora
        res.setHeader("Cache-Control", arquivo.startsWith(assets) ? "public, max-age=31536000, immutable" : "no-cache");
      },
    }),
  );

  // Rotas do React Router (/definir-senha...) não são arquivos: quem resolve é o index.html.
  // Um asset que não existe é 404 mesmo, senão o navegador receberia HTML como script
  router.use((req, res, next) => {
    if (req.path.startsWith("/assets/")) return next();
    res.set("Cache-Control", "no-cache");
    res.sendFile("index.html", { root: raiz });
  });

  return router;
}
