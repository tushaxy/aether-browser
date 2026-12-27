/** Kobra's rules as an ESLint flat config: spread it into `eslint.config.js` after the framework's own entries, which bring the TypeScript parser. */
import { plugin as shadcn } from '@shadcn/lint'

import kobra from './plugin.js'

export default [
  {
    files: ['**/*.{js,jsx,ts,tsx}'],
    plugins: { shadcn, kobra },
    rules: {
      'shadcn/no-unknown-classes': 'error',
      'shadcn/no-restyle': [
        'error',
        {
          allow: ['layout'],
          /* A trigger renders the element it is handed, so the classes on it are that element's. */
          contracts: [
            {
              pattern: 'Trigger$',
              allow: ['layout', 'color', 'typography', 'spacing', 'shape', 'effects', 'motion'],
            },
          ],
        },
      ],
      'shadcn/no-raw-colors': 'error',
      'shadcn/no-arbitrary-values': [
        'warn',
        {
          allow: [
            'text-*',
            'transition-*',
            'ease-*',
            'duration-*',
            'delay-*',
            'grid-cols-*',
            'grid-rows-*',
            'max-w-*',
            'min-w-*',
            'leading-*',
            'font-*',
            'content-*',
            '*:content-*',
          ],
        },
      ],
      'shadcn/no-inline-styles': 'warn',
      'shadcn/require-static-classes': 'warn',
      'kobra/no-raw-elements': 'error',
      'kobra/no-label-swap': 'error',
    },
  },
  /* The components are where a component is styled. */
  {
    files: ['**/components/ui/**'],
    rules: {
      'shadcn/no-restyle': 'off',
      'shadcn/no-raw-colors': 'off',
      'shadcn/no-arbitrary-values': 'off',
      'shadcn/no-inline-styles': 'off',
      'shadcn/require-static-classes': 'off',
      'kobra/no-raw-elements': 'off',
      'kobra/no-label-swap': 'off',
    },
  },
]
