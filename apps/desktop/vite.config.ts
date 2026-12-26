import { defineConfig } from 'vite'
import { electron } from '@srymh/vite-plugin-electron'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const minify = mode === 'production'
  const sourcemap = mode !== 'production'

  return {
    server: {
      port: 5174,
      strictPort: true,
    },
    plugins: [
      electron({
        main: {
          entry: 'src/main/index.ts',
          vite: {
            build: {
              sourcemap,
              minify,
              outDir: 'dist/main',
            },
            resolve: { tsconfigPaths: true },
          },
        },
        preload: {
          // MCP の stdio の中継も、Node で動く CJS として同じ仕組みで出す（main の入口は 1 つしか持てないため）
          entry: { index: 'src/preload/index.ts', 'mcp-bridge': 'src/mcp-bridge/main.ts' },
          vite: {
            build: {
              sourcemap: sourcemap ? 'inline' : false,
              minify,
              outDir: 'dist/preload',
            },
            resolve: { tsconfigPaths: true },
          },
        },
        renderer: {
          mode: 'external',
          devUrl: 'http://localhost:5173',
        },
        debug: {
          enabled: true,
          port: 9229,
          rendererPort: 9222,
        },
      }),
    ],
    clearScreen: false,
    resolve: { tsconfigPaths: true },
  }
})
