import { readFileSync } from 'node:fs';

import { appEntity, sourceRepository } from './app-entity.mjs';

export function productIdentity(config, lang, escape) {
  if (!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(config.version)) throw new Error('Invalid public release version');
  const version = escape(config.version);
  const en = lang === 'en';
  const prefix = en ? '/en' : '/cn';
  const link = (route, label) => `<a href="${prefix}${route}">${label}</a>`;
  const section = (title, body) => `<section class="reading-section"><h2>${title}</h2>${body}</section>`;
  const about = {
    route: '/about/',
    title: en ? 'About Pi Bot | Open-source local AI agent team' : '关于 Pi Bot｜开源本地 AI 助手与多 Bot 协作',
    heading: en ? 'About Pi Bot' : '关于 Pi Bot',
    description: en
      ? 'Pi Bot is an open-source AI agent team for macOS, Windows and Linux. Run Bots locally, add Claude Code or Codex, and handle approvals from a paired phone.'
      : 'Pi Bot 是支持 macOS、Windows 和 Linux 的开源本地 AI 助手。多个 Bot 可以分工，Claude Code 和 Codex 也能加入，配对手机后可远程审批。',
    body: en ? [
      section('What is Pi Bot?', `
        <p>Pi Bot is a local-first multi-agent app at <strong>pibot.space</strong>. Give named Bots work in private chats or group plans, and review their progress, deliverables, file changes and activity logs. Installed coding agents such as Claude Code and Codex can join as Bots.</p>
        <p>${link('/guides/bots-and-roles/', 'Create Bots and add coding agents')} · ${link('/guides/group-context/', 'Multi-Bot group plans')}</p>`),
      section('Where Pi Bot runs', `
        <ul>
          <li><strong>Desktop.</strong> The desktop app runs on macOS, Windows and Linux and can work on its own once you configure a model.</li>
          <li><strong>Voice.</strong> Dictate a message or talk while you work. Recordings stay on your computer. ${link('/guides/voice-conversation/', 'Voice setup and task controls')}</li>
          <li><strong>Phone.</strong> Pair Android or iPhone to chat, follow progress and approve actions. The iPhone app is in public beta on TestFlight. ${link('/guides/phone-and-runner/', 'Phone pairing and approvals')}</li>
          <li><strong>Runner.</strong> A paired Runner works with files and runs commands on another machine. The Pi Bot brain stays on the host and handles model calls and permission decisions. ${link('/guides/runners/', 'Runner setup and permissions')}</li>
          <li><strong>Always-on host.</strong> Run the Pi Bot brain on a Linux server, Raspberry Pi or supported NAS and pair your phone with that host. ${link('/guides/resident-host/', 'Always-on host setup')}</li>
        </ul>`),
      section('Models, data and approvals', `
        <p>Chat history, settings, memory and activity logs are stored on the machine running the Pi Bot brain. On the desktop you can use a local model through Ollama or configure an online model provider. An online provider receives the context it needs for a request, which can include conversation text or relevant file excerpts. Connected services have their own data boundaries.</p>
        <p>Tools follow Pi Bot’s permission rules. Actions that need approval appear as approval cards, including on paired phones. For each requested send it recognizes, Pi Bot asks before sending. Check the destination window and recipient before you approve.</p>
        <p>${link('/guides/models-and-keys/', 'Model setup')} · ${link('/guides/privacy-and-security/', 'Data flow and privacy')} · ${link('/guides/approvals-and-permissions/', 'Permissions and audit logs')}</p>`),
      section('Official downloads, releases and source', `
        <p>The current public release is <strong>v${version}</strong>. The download page lists desktop, Android and Runner installers, plus the iPhone TestFlight link. Pi Bot is open source under the <a href="${sourceRepository}/blob/main/LICENSE">Apache 2.0 license</a>.</p>
        <ul>
          <li>${link('/download/', 'Download Pi Bot')}</li>
          <li>${link('/releases/', 'Public releases and upgrade notes')}</li>
          <li>${link('/guides/', 'User manual with screenshots')}</li>
          <li><a href="${sourceRepository}">Pi Bot source code on GitHub</a></li>
        </ul>`),
    ].join('') : [
      section('Pi Bot 是什么？', `
        <p>Pi Bot 是 <strong>pibot.space</strong> 上的本地优先多 Bot 协作应用。你可以给不同的 Bot 起名，在私聊或群组计划里分工，查看任务进度、交付件、文件改动和操作记录。已安装的 Claude Code、Codex 等编程 Agent 也可以作为 Bot 加入。</p>
        <p>${link('/guides/bots-and-roles/', '创建 Bot 和接入编程 Agent')} · ${link('/guides/group-context/', '多 Bot 群组计划')}</p>`),
      section('Pi Bot 可以在哪些设备上运行', `
        <ul>
          <li><strong>桌面版。</strong>支持 macOS、Windows 和 Linux，配置模型后即可独立使用。</li>
          <li><strong>桌面语音。</strong>可以先听写再发送，也可以边用电脑边说话。录音留在本机。${link('/guides/voice-conversation/', '语音设置与任务控制')}</li>
          <li><strong>手机版。</strong>配对 Android 或 iPhone 后，可以聊天、跟进进度和远程审批。iPhone 版通过 TestFlight 公开测试。${link('/guides/phone-and-runner/', '手机配对与审批指南')}</li>
          <li><strong>执行端（Runner）。</strong>在另一台电脑上读写工作文件、执行命令。模型调用和权限判断仍由主机上的 Pi Bot 大脑负责。${link('/guides/runners/', '执行端安装与权限')}</li>
          <li><strong>常驻主机。</strong>在 Linux 服务器、树莓派或支持的 NAS 上运行 Pi Bot 大脑，再用手机配对这台主机。${link('/guides/resident-host/', '常驻主机安装指南')}</li>
        </ul>`),
      section('模型、数据与审批', `
        <p>聊天记录、设置、记忆和操作记录保存在运行 Pi Bot 大脑的设备上。桌面版可以用 Ollama 运行本地模型，也可以配置在线模型。在线模型服务商会收到本次请求所需的上下文，其中可能包含对话文字或相关文件片段。连接外部服务时，数据按该项功能的需要发送。</p>
        <p>工具调用遵循 Pi Bot 的权限设置。需要授权的操作会显示审批卡，配对的手机也可以处理。你让 Bot 发消息时，Pi Bot 对识别出的发送逐次询问。批准前请核对目标窗口、收件人和正文。</p>
        <p>${link('/guides/models-and-keys/', '模型配置')} · ${link('/guides/privacy-and-security/', '数据流转与隐私')} · ${link('/guides/approvals-and-permissions/', '权限、审批与操作记录')}</p>`),
      section('官方下载、版本与源码', `
        <p>当前公开版本为 <strong>v${version}</strong>。下载页提供桌面版、Android 和执行端安装包，以及 iPhone 的 TestFlight 入口。Pi Bot 采用 <a href="${sourceRepository}/blob/main/LICENSE">Apache 2.0 许可证</a>开源。</p>
        <ul>
          <li>${link('/download/', '下载 Pi Bot')}</li>
          <li>${link('/releases/', '版本记录与升级说明')}</li>
          <li>${link('/guides/', '带截图的使用手册')}</li>
          <li><a href="${sourceRepository}">GitHub 上的 Pi Bot 源码</a></li>
        </ul>`),
    ].join(''),
    schema: appEntity(lang),
  };
  const releases = releaseHistoryPage(config, lang, escape, link);
  return [about, releases];
}

const history = JSON.parse(readFileSync(new URL('../public/release-history.json', import.meta.url), 'utf8')).releases;

export function publicReleaseHistory(config) {
  // History is newest-first. A prepared release stays out of the site until it is current.
  const current = history.findIndex(release => release.version === config.version);
  const hasReleaseDate = release => /^\d{4}-\d{2}-\d{2}$/.test(release.date);
  if (current < 0 || !hasReleaseDate(history[current])) {
    throw new Error('The current public release needs a dated history entry');
  }
  return history.slice(current).filter(release =>
    /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(release.version) && hasReleaseDate(release));
}


/** /releases/: unified left-rail timeline with a sticky version index. */
function releaseHistoryPage(config, lang, escape, link) {
  const en = lang === 'en';
  const t = en ? {
    heading: 'Pi Bot releases',
    description: 'Browse every Pi Bot release in chronological order, with highlights, fixes, and upgrade notes.',
    kinds: { fix: 'Fix', feature: 'Feature', beta: 'Beta', first: 'First release' },
    parts: { desktop: 'Desktop', android: 'Android', runner: 'Runner' },
    downloadBtn: (v) => `Download v${v}`,
    installed: 'Already installed: <b>Menu › Check for updates</b>',
    manualInstall: 'Install or upgrade from the download page.',
    allVersions: 'All versions',
    tocTip: 'Desktop updates run in one click via Menu › Check for updates and keep all local chats, Bots, memories, and settings.',
    updatedScope: (xs) => `Updated: ${xs}`,
    moreItems: (n) => `Show ${n} more improvements & fixes`,
    itemCount: (n) => `${n} items`,
    collapse: 'Collapse',
    footnote: 'This timeline is updated with every public release.',
  } : {
    heading: '版本记录',
    description: '按时间线浏览 Pi Bot 每个版本的新功能、修复与升级说明。',
    kinds: { fix: '修复版', feature: '功能版', beta: '测试版', first: '首发版' },
    parts: { desktop: '桌面版', android: 'Android', runner: '执行端' },
    downloadBtn: (v) => `下载 v${v}`,
    installed: '已安装：<b>菜单 › 检查更新</b>',
    manualInstall: '从下载页获取对应平台安装包。',
    allVersions: '所有版本',
    tocTip: '桌面版可在「菜单 › 检查更新」一步升级，保留全部聊天、Bot、记忆与设置。',
    updatedScope: (xs) => `本次更新：${xs}`,
    moreItems: (n) => `展开其余 ${n} 项改进与修复`,
    itemCount: (n) => `${n} 项`,
    collapse: '收起',
    footnote: '版本记录会随每次公开发布更新。',
  };

  const list = publicReleaseHistory(config);
  const current = list[0];
  const notesLanguage = en ? 'en' : 'zh';
  const badge = (r) => `<span class="rh-badge rh-${escape(r.kind === 'beta' ? 'feature' : r.kind)}">${escape(t.kinds[r.kind] ?? r.kind)}</span>`;
  const partNames = (keys) => keys.map((k) => t.parts[k]).filter(Boolean).join(' · ');

  const splitLead = (text) => {
    const sep = en ? ': ' : '：';
    const idx = text.indexOf(sep);
    if (idx > 0 && idx < (en ? 38 : 22)) {
      return `<strong>${escape(text.slice(0, idx))}</strong>${escape(sep)}${escape(text.slice(idx + sep.length))}`;
    }
    return escape(text);
  };

  const extractTopics = (r) => {
    if (r.notes.sections) return r.notes.sections.slice(0, 4).map((s) => s.title[notesLanguage]).filter(Boolean);
    const sep = en ? ':' : '：';
    const topics = [];
    for (const line of r.notes[notesLanguage] ?? []) {
      if ((!en && (line.startsWith('升级说明：') || line.startsWith('感谢：'))) ||
          (en && (line.startsWith('Upgrading:') || line.startsWith('Thanks to')))) continue;
      const idx = line.indexOf(sep);
      if (idx > 0 && idx < (en ? 28 : 14)) {
        const label = line.slice(0, idx).trim();
        if (label && !topics.includes(label)) topics.push(label);
      }
      if (topics.length >= 4) break;
    }
    return topics;
  };

  const renderNotes = (r) => {
    if (r.notes.sections) {
      const intro = r.notes.introduction?.[notesLanguage]
        ? `<p class="rh-intro">${escape(r.notes.introduction[notesLanguage])}</p>` : '';
      const sections = r.notes.sections.map((s) => {
        const lines = s.items.map((item) => {
          const body = splitLead(item[notesLanguage]);
          if (!item.pullRequest) return body;
          const { number, author } = item.pullRequest;
          return `${body} <a href="${sourceRepository}/pull/${escape(String(number))}">#${escape(String(number))} · @${escape(author)}</a>`;
        });
        return `<div class="rh-group"><h3>${escape(s.title[notesLanguage])}</h3><ul class="rh-list">${lines.map((l) => `<li>${l}</li>`).join('')}</ul></div>`;
      }).join('');
      return `${intro}${sections}`;
    }

    const raw = r.notes[notesLanguage] ?? [];
    let upgradeNote = null;
    let thanksNote = null;
    const mainItems = [];
    for (const line of raw) {
      if ((!en && line.startsWith('升级说明：')) || (en && line.startsWith('Upgrading:'))) upgradeNote = line;
      else if ((!en && line.startsWith('感谢：')) || (en && line.startsWith('Thanks to'))) thanksNote = line;
      else mainItems.push(line);
    }

    const parts = [];
    if (upgradeNote) parts.push(`<div class="rh-callout">${splitLead(upgradeNote)}</div>`);
    const split = mainItems.length >= 12;
    const topItems = split ? mainItems.slice(0, 6) : mainItems;
    const restItems = split ? mainItems.slice(6) : [];
    parts.push(`<ul class="rh-list">${topItems.map((l) => `<li>${splitLead(l)}</li>`).join('')}</ul>`);
    if (restItems.length) {
      parts.push(`<details class="rh-more"><summary>${escape(t.moreItems(restItems.length))}</summary><ul class="rh-list">${restItems.map((l) => `<li>${splitLead(l)}</li>`).join('')}</ul></details>`);
    }
    if (thanksNote) parts.push(`<p class="rh-thanks">${splitLead(thanksNote)}</p>`);
    return parts.join('');
  };

  const countItems = (r) => r.notes.sections
    ? r.notes.sections.reduce((acc, s) => acc + s.items.length, 0)
    : (r.notes[notesLanguage]?.length ?? 0);

  const voiceGuide = link('/guides/voice-conversation/', en ? 'Set up voice conversations and learn the stop commands' : '设置语音对话，了解如何暂停、停止和关麦');
  const nodes = list.map((r, index) => {
    const ver = escape(r.version);
    const scopeText = escape(partNames(r.updated));
    if (index === 0) {
      return `<li class="rh-node is-latest" id="v${ver}">
        <span class="rh-dot" aria-hidden="true"></span>
        <div class="rh-head"><h2>v${ver}</h2>${badge(r)}<time datetime="${escape(r.date)}">${escape(r.date)}</time><span class="rh-scope">${scopeText}</span></div>
        <div class="rh-body">${r.version === '0.4.0' ? `<p>${voiceGuide}</p>` : ''}${renderNotes(r)}</div>
      </li>`;
    }
    const topics = extractTopics(r);
    const fallbackLine = r.notes.sections
      ? (r.notes.introduction?.[notesLanguage] ?? '')
      : (r.notes[notesLanguage]?.[0] ?? '');
    const excerpt = topics.length
      ? topics.join(' · ')
      : (fallbackLine.length > (en ? 92 : 52) ? `${fallbackLine.slice(0, en ? 92 : 52)}…` : fallbackLine);
    return `<li class="rh-node" id="v${ver}">
      <span class="rh-dot" aria-hidden="true"></span>
      <details class="rh-fold">
        <summary>
          <div class="rh-head">
            <h2>v${ver}</h2>${badge(r)}<time datetime="${escape(r.date)}">${escape(r.date)}</time>
            <span class="rh-count"><span class="rh-count-open">${escape(t.itemCount(countItems(r)))}</span><span class="rh-count-close">${escape(t.collapse)}</span><span class="rh-chev" aria-hidden="true">▸</span></span>
          </div>
          <p class="rh-excerpt">${escape(excerpt)}</p>
        </summary>
        <div class="rh-body rh-body-old">
          <p class="rh-meta-line">${escape(t.updatedScope(partNames(r.updated)))}</p>
          ${renderNotes(r)}
        </div>
      </details>
    </li>`;
  }).join('\n');

  const tocLinks = list.map((r, index) => {
    const ver = escape(r.version);
    return `<li><a href="#v${ver}"${index === 0 ? ' class="is-current"' : ''}><span>v${ver}</span><small>${escape(r.date.slice(5))}</small></a></li>`;
  }).join('\n');

  const upgradeHint = current.from?.inApp === false ? t.manualInstall : t.installed;
  const downloadHref = `${en ? '/en' : '/cn'}/download/`;

  return {
    route: '/releases/',
    title: en ? `Pi Bot v${current.version} release notes and version history` : `Pi Bot v${current.version} 更新说明与历史版本`,
    heading: t.heading,
    description: current.version === '0.4.0'
      ? (en ? 'Pi Bot 0.4.0 adds voice conversations, local dictation and background computer use. Read about approvals, microphone controls, upgrade steps and known limits.'
        : 'Pi Bot 0.4.0 支持本地语音输入、连续语音对话和后台操作电脑。查看如何关麦、停止任务和手动审批，以及微信接入后的回退限制与历次更新。')
      : t.description,
    modified: current.date,
    schema: appEntity(lang),
    body: `<div class="rh-actions">
      <a class="button button-brand" href="${downloadHref}">${escape(t.downloadBtn(current.version))} <span aria-hidden="true">↗</span></a>
      <span class="rh-upgrade-hint">${upgradeHint}</span>
    </div>
    <div class="rh-layout">
      <ol class="rh-timeline">${nodes}</ol>
      <aside class="rh-toc" aria-label="${escape(t.allVersions)}">
        <p class="rh-toc-title">${escape(t.allVersions)}</p>
        <ul>${tocLinks}</ul>
        <p class="rh-toc-tip">${escape(t.tocTip)}</p>
      </aside>
    </div>
    <p class="rh-note">${escape(t.footnote)}</p>`,
  };
}
