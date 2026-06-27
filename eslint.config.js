import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'tmp_*.cjs', 'tmp_*.json']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // ── correctness ที่บังคับให้ error และเราแก้จริงทั้งหมด ──
      'no-unused-vars': ['error', { varsIgnorePattern: '^_', argsIgnorePattern: '^_' }],

      // ── React Compiler / react-hooks v7 (เข้มมาก) ──
      // กฎกลุ่มนี้ต้อง refactor พฤติกรรมทีละจุด + ทดสอบในแอป production
      // จึงตั้งเป็น "warn" เพื่อ track ไว้ ไม่ block CI และไม่เสี่ยงพังของเดิม
      // (ค่อยทยอยแก้เป็น error ทีละไฟล์เมื่อมี test ครอบ)
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/static-components': 'warn',
      'react-hooks/exhaustive-deps': 'warn',
      'react-hooks/preserve-manual-memoization': 'warn',
      'react-hooks/immutability': 'warn',
      'react-refresh/only-export-components': 'warn',
      // dead write = code smell ไม่ใช่ correctness — แก้ผิดเสี่ยง logic จึง track เป็น warn
      'no-useless-assignment': 'warn',
      // purity (เรียก Date.now()/new Date() ตอน render) = เสี่ยงกับ React 19 จริง → คงไว้เป็น error และแก้ให้หมด
      'react-hooks/purity': 'error',
    },
  },
])
