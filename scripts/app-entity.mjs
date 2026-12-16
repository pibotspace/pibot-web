import { readFileSync } from 'node:fs';
import { origin, sitePath } from './site-locales.mjs';

// One definition of the desktop app entity. The homepage, About and Download pages all share the
// same @id, so search engines and AI answers should see the same facts on each of them.
export const sourceRepository = 'https://github.com/pibotspace/PiBot';
const releases = JSON.parse(readFileSync(new URL('../public/releases.json', import.meta.url), 'utf8'));

export const appSummary = {
  zh: 'Pi Bot 是开源本地 AI 助手。多个 Bot 在你的电脑上分工、交接任务和处理文件，Claude Code、Codex 等编程助手也能作为 Bot 加入。支持 Windows、macOS、Linux，可配对 Android 手机或 iPhone 远程审批。',
  en: 'Pi Bot is an open-source local AI assistant. Multiple Bots divide work, hand off tasks and handle files on your computer, and coding agents such as Claude Code and Codex can join as Bots. Runs on Windows, macOS and Linux, and pairs with an Android phone or iPhone for remote approvals.',
};

export function appEntity(lang) {
  const version = releases.version;
  const released = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(version ?? '');
  return {
    '@type': 'SoftwareApplication',
    '@id': origin + '/#desktop-app',
    name: 'Pi Bot',
    alternateName: 'PiBot',
    url: origin + sitePath('/', lang),
    description: appSummary[lang],
    applicationCategory: 'ProductivityApplication',
    operatingSystem: 'macOS 13 or later, Windows 10/11, 64-bit Linux',
    ...(released && { softwareVersion: version }),
    installUrl: origin + sitePath('/download/', lang),
    downloadUrl: origin + sitePath('/download/', lang),
    releaseNotes: origin + sitePath('/releases/', lang) + (released ? `#v${version}` : ''),
    image: origin + '/assets/og.jpg',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    license: 'https://www.apache.org/licenses/LICENSE-2.0',
    sameAs: [sourceRepository],
  };
}
