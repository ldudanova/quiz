import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { demoServer } from './dev/demoServer.ts'

// npm run dev  — с настоящим Supabase (нужен .env)
// npm run demo — без интернета и регистрации: база в памяти, исчезает при остановке
export default defineConfig(({ mode }) => ({
  base: './', // относительные пути: сайт работает по любому адресу
  plugins: [react(), tailwindcss(), mode === 'demo' && demoServer()],
}))
