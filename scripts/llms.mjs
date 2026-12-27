import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { appSummary, sourceRepository } from './app-entity.mjs';
import { origin, sitePath } from './site-locales.mjs';

// llms.txt (https://llmstxt.org): a plain-text map of the official pages for AI assistants and
// agents. llms-full.txt carries the whole manual as Markdown, so an answer can quote the steps
// instead of guessing from page fragments. Both are generated from the same guide sources.
const url = (route, lang) => origin + sitePath(route, lang);

function pages(lang) {
  const en = lang === 'en';
  return [
    ['/download/', en ? 'Download' : '下载', en ? 'Desktop and Android installers, iOS TestFlight, Runner and browser extensions, and links to resident host packages.' : '桌面和 Android 安装包、iOS TestFlight、执行端、浏览器扩展，以及常驻主机安装包入口。'],
    ['/releases/', en ? 'Releases' : '版本记录', en ? 'What each version changed and how to update.' : '每个版本改了什么、怎么升级。'],
    ['/guides/', en ? 'User guide' : '使用手册', en ? 'The full manual with screenshots.' : '带截图的完整使用手册。'],
    ['/roles/', en ? 'Role library' : '角色库', en ? 'Official Bot roles and group templates.' : '官方 Bot 角色和群聊模板。'],
    ['/about/', en ? 'About' : '关于', en ? 'Official product identity, source code and license.' : '官方产品身份、源码与许可证。'],
    ['/privacy/', en ? 'Privacy policy' : '隐私政策', en ? 'How local data, model providers and website statistics are handled.' : '本地数据、模型服务商和网站统计的处理方式。'],
  ].map(([route, title, note]) => `- [${title}](${url(route, lang)}): ${note}`);
}

function guideList(articles, lang) {
  return articles.map(({ slug, heading, description }) => `- [${heading}](${url(`/guides/${slug}/`, lang)}): ${description}`);
}

export async function writeLlmsFiles(output, articles, release) {
  const currentNotes = lang => `${url('/releases/', lang)}#v${release.version}`;
  const englishFacts = [
    `- Official website: ${origin} (Chinese: ${url('/', 'zh')}, English: ${url('/', 'en')})`,
    `- Source code: ${sourceRepository} (Apache License 2.0)`,
    `- Current stable release: [v${release.version} (${release.date})](${currentNotes('en')})`,
    '- Desktop: macOS 13 or later (Apple silicon and Intel), Windows 10/11, and 64-bit Linux.',
    `- [Desktop voice](${url('/guides/voice-conversation/', 'en')}): dictate or talk to a Bot. Audio stays on the computer. Text sent to an online model leaves the device. Approval requires a click.`,
    `- [Resident host](${url('/guides/resident-host/', 'en')}): run the Pi Bot brain on your own 64-bit Linux server, NAS, or Raspberry Pi, and use the paired phone as the interface. No desktop app needs to be running.`,
    `- [Runner](${url('/guides/runners/', 'en')}): executes approved tasks on another machine. Its paired brain, on a desktop or resident host, manages Bots, conversations, model credentials, and approvals.`,
    '- Models: bring your own: cloud providers with your API key, a ChatGPT subscription login, or local models such as Ollama',
    `- [Data and privacy](${url('/guides/privacy-and-security/', 'en')}): chats, settings, memory, and the audit log are stored on the machine running the brain. Local model inference can stay on your network. Online model providers and optional integrations receive the data needed for their enabled features.`,
    `- [Permissions and approvals](${url('/guides/approvals-and-permissions/', 'en')}): tools follow the active permission policy. Actions that require authorization show an approval card and are recorded in the activity log.`,
    '- Coding agents: Claude Code, Codex, Cursor, OpenCode, Antigravity and other ACP agents already on the computer can join as Bots and work in groups with the others; they keep their own sign-in and billing, run in Pi Bot\'s sandbox and follow the same permission rules',
    `- [Messaging apps](${url('/guides/messaging-apps/', 'en')}): connect Telegram, WeChat, Feishu/Lark, WeCom, DingTalk, Slack or Discord. WeChat has separate account, private-chat and downgrade restrictions.`,
    `- [Phone pairing](${url('/guides/phone-and-runner/', 'en')}): the Android app and iPhone TestFlight beta pair with a desktop or resident host for chat and approvals. The connection is end-to-end encrypted, direct where possible or through a relay.`,
    '- Other products and projects are also called Pi Bot or PiBot; this file describes the desktop app at pibot.space',
  ];
  const chineseFacts = [
    `- 官方源码：${sourceRepository}（Apache-2.0）`,
    `- 当前稳定版：[v${release.version}（${release.date}）](${currentNotes('zh')})`,
    '- 桌面版支持 macOS 13 及以上（Apple 芯片与 Intel）、Windows 10/11 和 64 位 Linux。',
    `- [桌面语音](${url('/guides/voice-conversation/', 'zh')})支持听写和对话。录音留在电脑上，发送的文字可能交给在线模型，批准操作需要手动点击。`,
    `- [常驻主机](${url('/guides/resident-host/', 'zh')})让 Pi Bot 大脑运行在自己的 64 位 Linux 服务器、NAS 或树莓派上，用配对的手机聊天、配置模型和处理审批，无需保持桌面应用运行。`,
    `- [执行端 Runner](${url('/guides/runners/', 'zh')})在另一台机器执行获准的任务。Bot、会话、模型密钥和审批由配对的桌面或常驻主机管理。`,
    `- [手机版](${url('/guides/phone-and-runner/', 'zh')})支持 Android 和 iPhone（TestFlight 公开测试），可以配对桌面端或常驻主机。设备连接采用端到端加密，能直连则直连，需要时走中继。`,
    `- [隐私与安全](${url('/guides/privacy-and-security/', 'zh')})说明数据存放和外连范围。聊天、设置、记忆和审计记录保存在运行大脑的机器上。使用在线模型或主动接入外部服务时，相应服务会收到完成该功能所需的数据。`,
  ];
  const index = [
    '# Pi Bot',
    '',
    `> ${appSummary.en}`,
    '',
    appSummary.zh,
    '',
    '## Key facts',
    '',
    ...englishFacts,
    '',
    '## Official pages',
    '',
    ...pages('en'),
    '',
    '## User guide (English)',
    '',
    ...guideList(articles.en, 'en'),
    '',
    '## 产品概况',
    '',
    ...chineseFacts,
    '',
    '## 官方页面（中文）',
    '',
    ...pages('zh'),
    '',
    '## 使用手册（中文）',
    '',
    ...guideList(articles.zh, 'zh'),
    '',
    '## Optional',
    '',
    `- [Full user guide as Markdown](${origin}/llms-full.txt): every chapter in English, then in Chinese`,
    '',
  ].join('\n');
  const chapter = (lang) => ({ slug, heading, markdown }) =>
    `# ${heading}\n\nSource: ${url(`/guides/${slug}/`, lang)}\n\n${markdown.trim()}\n`;
  const releaseSection = lang => {
    const en = lang === 'en';
    const heading = en ? 'Current stable release' : '当前稳定版';
    const source = en ? 'Published release notes' : '官方发布说明';
    const notes = release.notes[lang].map(note => `- ${note}`).join('\n');
    return `## ${heading} · v${release.version} · ${release.date}\n\n[${source}](${currentNotes(lang)})\n\n${notes}\n`;
  };
  const full = [
    `# Pi Bot user guide\n\n> ${appSummary.en}\n\nOfficial website: ${origin} · Source code: ${sourceRepository}\n`,
    releaseSection('en'),
    ...articles.en.map(chapter('en')),
    `# Pi Bot 使用手册（中文）\n\n> ${appSummary.zh}\n`,
    releaseSection('zh'),
    ...articles.zh.map(chapter('zh')),
  ].join('\n---\n\n');
  await writeFile(path.join(output, 'llms.txt'), index);
  await writeFile(path.join(output, 'llms-full.txt'), full);
}
