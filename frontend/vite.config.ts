import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Falha se a porta estiver ocupada, em vez de trocar de endereço sem avisar
    port: 5173,
    strictPort: true,
    // O navegador vê front e API na mesma origem, como o cookie de sessão exige.
    // 127.0.0.1 é o endereço em que a API escuta (localhost pode virar ::1)
    proxy: { '/api': 'http://127.0.0.1:3333' },
  },
})
