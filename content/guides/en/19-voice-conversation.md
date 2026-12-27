# Voice input and conversations on desktop

Pi Bot 0.4.0 lets you dictate a message, edit it, then send it. You can also talk to a Bot while working in another app. Both options start in the [desktop app](https://pibot.space/en/download/).

## Which models do I need?

1. [Set up a chat model](09-models-and-keys.md). Open **Settings › Voice**, turn on **Voice input**, and allow microphone access.
2. Download **Accurate recognition** to see the transcript when you finish speaking. Add **Live text** to see words as you speak and corrections when you pause.
3. For conversation mode, also download **Voice activity**. To hear replies in English or Chinese, download **Speech** and turn on **Answer out loud**.

Recordings stay on your computer. Text you send becomes part of the chat. If you use an online model, the provider receives the text and context it needs to process the request. See [data and privacy](13-privacy-and-security.md).

## How do I dictate a message?

In a chat, press **⌘⇧M** on Mac or **Ctrl+Shift+M** on Windows and Linux to start recording. Press again to stop. Check names, dates and numbers before sending.

## How do I talk while using another app?

Click **Start a voice conversation** next to the chat box. Or press **Option+Space** on Mac or **Alt+Space** on Windows and Linux, check the Bot shown on the left, and click **Talk**.

Try saying “Draft a reply to the customer. Don’t send it yet.” Switch back to your document and say “Make it a little friendlier.” Your first message and the first one after a quiet spell wait briefly so you can click **Undo**. Starting with the Bot’s name skips this wait.

## What’s the difference between wait, stop and goodbye?

| Goal | Action | Result |
|---|---|---|
| Pause the next step | Say “wait” | Once the Bot finishes speaking, say “continue” to resume |
| End the task | Say “stop” or click **Stop** on the Live Island | The current task and its background commands stop |
| End the conversation | Say “goodbye” | The microphone closes and the task keeps running |
| Turn off the microphone temporarily | Click **Mute** | Capture stops. In 0.4.0, saying “mute” only silences the reply and leaves the microphone on |

Conversation mode keeps listening until you mute or end it. It is off after a restart. Use **Stop** to end a task. Moving the mouse or typing may leave it running. A click or paste already sent may still take effect, and messages marked “Up next” will still start. More than two seconds after a task ends, click **Stop** beside each remaining background command.

## Can other voices trigger actions or grant approval?

Pi Bot cannot tell who is speaking. Nearby voices and video dialogue can sound like instructions. Turn on **Only listen when called by name** and give the Bot a name with at least two characters. Use its name each time you speak, including when you say “continue”. “Stop”, “wait” and “no” to decline an approval work without the name. Click **Mute** or end the conversation before leaving your computer.

When a single approval is pending, say “no” to decline. A spoken “yes” cannot grant permission. Check the window, recipient and message. If Live Island offers approval for a high-risk request, click **Allow**, wait for **Yes, allow it** and click again. If it offers **Review in window**, check the request in the main window. See [approvals and keyboard controls](05-approvals-and-permissions.md#answering-elsewhere).

## What if a browser task stalls?

Public links in one-to-one voice conversations usually open in your own browser. Check that the [Pi Bot extension](https://pibot.space/en/download/#browser-extension) is connected in that browser. If a page search or playback stalls, check the page and activity log before giving further instructions by text. The 0.4.0 release notes recommend updating to extension 0.0.4.7 when available in the store for faster stops and to avoid rare duplicate clicks or uploads. See the [0.4.0 release notes](https://pibot.space/en/releases/#v0.4.0) for other limits.
