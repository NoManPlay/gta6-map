/**
 * [INPUT]: 依赖 react、react-dom/client、./styles/global.css 与 ./App
 * [OUTPUT]: 将 React 19 根组件挂载到 #root 节点
 * [POS]: 前端应用唯一 DOM 入口文件
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/global.css';
import { App } from './App';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('未找到 #root 挂载节点');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
