// @ts-check

import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
import security from 'eslint-plugin-security';

export default defineConfig(
  js.configs.recommended,
  tseslint.configs.recommended,
  security.configs.recommended,
);
