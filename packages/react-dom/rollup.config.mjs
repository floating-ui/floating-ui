// @ts-check
import {defineRollupConfig} from 'config';

export default defineRollupConfig({
  input: [
    {
      name: 'react-dom',
      path: './src/index.ts',
      globalVariableName: 'FloatingUIReactDOM',
    },
    {
      name: 'react-dom.anchor',
      path: './src/anchor/index.ts',
      globalVariableName: 'FloatingUIReactDOMAnchor',
    },
  ],
  globals: {
    react: 'React',
    'react-dom': 'ReactDOM',
    '@floating-ui/core': 'FloatingUICore',
    '@floating-ui/dom': 'FloatingUIDOM',
    '@floating-ui/dom/anchor': 'FloatingUIDOMAnchor',
  },
  outputs: {
    cjs: false,
    browser: false,
  },
});
