import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'htdocs/**/*', 'supabase/**/*', 'app/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
