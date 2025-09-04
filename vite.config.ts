import { resolve } from 'path';
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

// https://vitejs.dev/config/
export default defineConfig({
  build: {
    lib: {
      // Could also be a dictionary or array of multiple entry points
      entry: resolve(__dirname, 'src/index.ts'),
      name: 'BezierSplineEval',
      // the proper extensions will be added
      fileName: 'bezier-spline-eval',
    },
  },
  plugins: [
    dts({
        insertTypesEntry: true
    })
  ],
  test: {
    globals: true,
    environment: 'node',
  },
});
