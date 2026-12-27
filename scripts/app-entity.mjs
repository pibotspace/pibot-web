import { readFileSync } from 'node:fs';
import { origin, sitePath } from './site-locales.mjs';

// One definition of the desktop app entity. The homepage, About and Download pages all share the
// same @id, so search engines and AI answers should see the same facts on each of them.
export const sourceRepository = 'https://github.com/pibotspace/PiBot';
const releases = JSON.parse(readFileSync(new URL('../public/releases.json', import.meta.url), 'utf8'));

export const appSummary = {
  zh: 'Pi Bot 是开源本地 AI 助手。用语音或文字安排多个 Bot 在电脑上处理文件、操作应用，配对手机后可远程审批。支持 macOS、Windows 和 Linux。',
  en: 'Talk to Pi Bot or type a task. Let multiple Bots work with files and apps on your computer and review requests on your phone. Open source for Mac, Windows and Linux.',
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
