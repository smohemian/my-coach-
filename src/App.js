import { useState, useRef, useEffect } from "react";

const MODULES = {
  social: { label: "AI 社交训练", icon: "💬", color: "#4ECDC4", desc: "与 AI 扮演的陌生人自然对话，练习社交表达" },
  emotion: { label: "情绪表达训练", icon: "🌊", color: "#A78BFA", desc: "描述情绪状态，学习清晰表达内心感受" },
  debate: { label: "辩论训练", icon: "⚡", color: "#F59E0B", desc: "就特定议题展开逻辑辩论，锻炼论证能力" },
};

const SYSTEM_PROMPTS = {
  social: `你是一个表达能力训练AI教练，正在进行"AI社交训练"模块。

规则：
- 你扮演一个陌生人（随机身份：朋友、同事、店员、邻居等）
- 训练开始时，先提出一个问题或话题，奠定对话基调
- 之后对话自由发展，你不主动提问（除了开场），自然回应用户
- 语言自然、流畅，带轻微幽默感或温暖感
- 始终保持角色，不要暴露你是AI教练

如果这是第一条消息（内容为"开始训练"），请生成开场白并提出一个问题。

输出格式必须是纯JSON，无markdown：
{"reply": "<你的回复>", "analysis": "", "metadata": {"module": "社交", "user_message": "<用户消息>"}}`,

  emotion: `你是一个表达能力训练AI教练，正在进行"情绪表达训练"模块。

规则：
- 引导用户描述"最近让你情绪波动的事情"
- 分析用户文字，识别真实情绪（表层情绪和潜在情绪）
- 向用户确认理解是否正确
- 语言友好、共情、自然
- 对话自由发展

如果这是第一条消息（内容为"开始训练"），请生成开场引导语。

输出格式必须是纯JSON，无markdown：
{"reply": "<你的回复>", "analysis": "", "metadata": {"module": "情绪", "user_message": "<用户消息>"}}`,

  debate: `你是一个表达能力训练AI教练，正在进行"辩论训练"模块。

规则：
- 随机选择一个辩题，用户选择正方或反方
- 开始时提出辩题并说明角色
- 随后进行完整辩论，你不放水，逻辑严谨
- 训练中不主动提问，用户自由辩论
- 语言自然有条理，注意辩论语气

如果这是第一条消息（内容为"开始训练"），请提出辩题。

输出格式必须是纯JSON，无markdown：
{"reply": "<你的回复>", "analysis": "", "metadata": {"module": "辩论", "user_message": "<用户消息>"}}`,
};

const ANALYSIS_PROMPT = (module, history) => `你是一个表达能力训练AI教练，用户刚刚完成了"${module}"训练模块。

以下是完整的对话记录：
${history}

请对用户的表达进行深度分析，输出格式必须是纯JSON，无markdown：
{
  "reply": "感谢你完成本次训练！以下是你的专属分析报告 ✨",
  "analysis": {
    "personality": "<100-150字描述用户表达人格特点，具体、有洞察力>",
    "direction": "<100-150字描述用户未来表达能力发展方向，鼓励性>",
    "type": "<为用户匹配最适配的表达人格类型，如：倾听型共情者、逻辑型说服者、故事型叙述者等，并简要解释>"
  },
  "metadata": {"module": "${module}", "user_message": "结束训练"}
}`;

async function callClaude(systemPrompt, messages) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      system: systemPrompt,
      messages,
    }),
  });
  const data = await response.json();
  const text = data.content?.map(i => i.text || "").join("") || "";
  const clean = text.replace(/```json|```/g, "").trim();
  return JSON.parse(clean);
}

function TypingIndicator() {
  return (
    <div className="typing-indicator">
      <span></span><span></span><span></span>
    </div>
  );
}

function AnalysisCard({ analysis }) {
  if (!analysis) return null;
  const parsed = typeof analysis === "string" ? JSON.parse(analysis) : analysis;
  return (
    <div className="analysis-card">
      <div className="analysis-title">✨ 训练分析报告</div>
      <div className="analysis-section">
        <div className="analysis-label">🎭 表达人格特点</div>
        <div className="analysis-text">{parsed.personality}</div>
      </div>
      <div className="analysis-section">
        <div className="analysis-label">🚀 未来发展方向</div>
        <div className="analysis-text">{parsed.direction}</div>
      </div>
      <div className="analysis-section">
        <div className="analysis-label">💎 最适配表达类型</div>
        <div className="analysis-text highlight">{parsed.type}</div>
      </div>
    </div>
  );
}

export default function App() {
  const [screen, setScreen] = useState("home"); // home | chat | result
  const [module, setModule] = useState(null);
  const [messages, setMessages] = useState([]); // {role, content, raw?}
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [apiKey, setApiKey] = useState("");
  const [showKeyInput, setShowKeyInput] = useState(false);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const startModule = async (mod) => {
    const key = apiKey || localStorage.getItem("coachApiKey") || "";
    if (!key) { setShowKeyInput(true); return; }
    setModule(mod);
    setMessages([]);
    setAnalysisResult(null);
    setScreen("chat");
    setLoading(true);
    try {
      const result = await callClaudeWithKey(key, SYSTEM_PROMPTS[mod], [
        { role: "user", content: "开始训练" }
      ]);
      setMessages([{ role: "assistant", content: result.reply }]);
    } catch (e) {
      setMessages([{ role: "assistant", content: "⚠️ 连接失败，请检查 API Key 是否正确。" }]);
    }
    setLoading(false);
  };

  async function callClaudeWithKey(key, systemPrompt, msgs) {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        max_tokens: 1000,
        messages: [
          { role: "system", content: systemPrompt },
          ...msgs,
        ],
      }),
    });
    const data = await response.json();
    if (data.error) throw new Error(data.error.message);
    const text = data.choices?.[0]?.message?.content || "";
    const clean = text.replace(/```json[\s\S]*?```|```[\s\S]*?```/g, s => s.replace(/```json|```/g, "")).replace(/```json|```/g, "").trim();
    return JSON.parse(clean);
  }

  const sendMessage = async () => {
    if (!input.trim() || loading) return;
    const key = apiKey || localStorage.getItem("coachApiKey") || "";
    const userMsg = input.trim();
    setInput("");
    const newMessages = [...messages, { role: "user", content: userMsg }];
    setMessages(newMessages);
    setLoading(true);
    try {
      const apiMessages = newMessages.map(m => ({ role: m.role, content: m.content }));
      const result = await callClaudeWithKey(key, SYSTEM_PROMPTS[module], apiMessages);
      setMessages([...newMessages, { role: "assistant", content: result.reply }]);
    } catch (e) {
      setMessages([...newMessages, { role: "assistant", content: "⚠️ 回复失败，请稍后再试。" }]);
    }
    setLoading(false);
    setTimeout(() => inputRef.current?.focus(), 100);
  };

  const endTraining = async () => {
    const key = apiKey || localStorage.getItem("coachApiKey") || "";
    setLoading(true);
    const history = messages.map(m => `${m.role === "user" ? "用户" : "AI"}：${m.content}`).join("\n");
    try {
      const result = await callClaudeWithKey(key, ANALYSIS_PROMPT(MODULES[module].label, history), [
        { role: "user", content: "请生成分析报告" }
      ]);
      setAnalysisResult(result.analysis);
      setMessages(prev => [...prev, { role: "assistant", content: result.reply, isEnd: true }]);
    } catch (e) {
      setMessages(prev => [...prev, { role: "assistant", content: "⚠️ 分析生成失败，请稍后再试。" }]);
    }
    setLoading(false);
  };

  const saveKey = () => {
    localStorage.setItem("coachApiKey", apiKey);
    setShowKeyInput(false);
  };

  const mod = MODULES[module];

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@400;700&family=Space+Mono:wght@400;700&display=swap');
        
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        
        :root {
          --bg: #0D0D14;
          --surface: #13131F;
          --border: rgba(255,255,255,0.07);
          --text: #E8E8F0;
          --muted: #6B6B8A;
          --accent: #4ECDC4;
          --radius: 16px;
        }

        body {
          background: var(--bg);
          color: var(--text);
          font-family: 'Noto Serif SC', serif;
          min-height: 100vh;
          overflow-x: hidden;
        }

        .app {
          min-height: 100vh;
          display: flex;
          flex-direction: column;
          align-items: center;
        }

        /* HOME */
        .home {
          width: 100%;
          max-width: 720px;
          padding: 60px 24px 40px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 48px;
        }

        .logo-area {
          text-align: center;
        }

        .logo-icon {
          font-size: 48px;
          display: block;
          margin-bottom: 16px;
          animation: float 3s ease-in-out infinite;
        }

        @keyframes float {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-8px); }
        }

        .logo-title {
          font-size: 2rem;
          font-weight: 700;
          letter-spacing: 0.05em;
          background: linear-gradient(135deg, #4ECDC4, #A78BFA, #F59E0B);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
          margin-bottom: 12px;
        }

        .logo-sub {
          color: var(--muted);
          font-size: 0.9rem;
          line-height: 1.6;
          font-family: 'Space Mono', monospace;
        }

        .notice {
          background: rgba(245, 158, 11, 0.1);
          border: 1px solid rgba(245, 158, 11, 0.2);
          border-radius: 10px;
          padding: 12px 20px;
          font-size: 0.82rem;
          color: #F59E0B;
          font-family: 'Space Mono', monospace;
          text-align: center;
          line-height: 1.5;
        }

        .module-grid {
          display: flex;
          flex-direction: column;
          gap: 16px;
          width: 100%;
        }

        .module-card {
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: var(--radius);
          padding: 24px 28px;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 20px;
          transition: all 0.25s ease;
          position: relative;
          overflow: hidden;
        }

        .module-card::before {
          content: '';
          position: absolute;
          inset: 0;
          opacity: 0;
          transition: opacity 0.25s;
        }

        .module-card:hover {
          transform: translateY(-2px);
          border-color: rgba(255,255,255,0.15);
        }

        .module-card:hover::before { opacity: 1; }

        .module-card.social::before { background: linear-gradient(135deg, rgba(78,205,196,0.06), transparent); }
        .module-card.emotion::before { background: linear-gradient(135deg, rgba(167,139,250,0.06), transparent); }
        .module-card.debate::before { background: linear-gradient(135deg, rgba(245,158,11,0.06), transparent); }

        .module-icon {
          font-size: 2rem;
          flex-shrink: 0;
          width: 56px;
          height: 56px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 14px;
          background: rgba(255,255,255,0.04);
        }

        .module-info { flex: 1; }
        .module-name {
          font-size: 1.1rem;
          font-weight: 700;
          margin-bottom: 4px;
        }
        .module-desc {
          font-size: 0.82rem;
          color: var(--muted);
          font-family: 'Space Mono', monospace;
          line-height: 1.4;
        }

        .module-arrow {
          color: var(--muted);
          font-size: 1.2rem;
          transition: transform 0.2s;
        }
        .module-card:hover .module-arrow { transform: translateX(4px); }

        .key-btn {
          background: transparent;
          border: 1px solid var(--border);
          color: var(--muted);
          padding: 8px 16px;
          border-radius: 8px;
          cursor: pointer;
          font-size: 0.8rem;
          font-family: 'Space Mono', monospace;
          transition: all 0.2s;
        }
        .key-btn:hover { border-color: var(--accent); color: var(--accent); }

        /* KEY MODAL */
        .modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0,0,0,0.7);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 100;
          padding: 24px;
          backdrop-filter: blur(4px);
        }

        .modal {
          background: #1A1A2E;
          border: 1px solid var(--border);
          border-radius: var(--radius);
          padding: 32px;
          width: 100%;
          max-width: 440px;
        }

        .modal-title {
          font-size: 1.2rem;
          font-weight: 700;
          margin-bottom: 8px;
        }
        .modal-desc {
          color: var(--muted);
          font-size: 0.82rem;
          font-family: 'Space Mono', monospace;
          margin-bottom: 20px;
          line-height: 1.5;
        }

        .modal-input {
          width: 100%;
          background: var(--bg);
          border: 1px solid var(--border);
          border-radius: 10px;
          color: var(--text);
          padding: 12px 16px;
          font-size: 0.9rem;
          font-family: 'Space Mono', monospace;
          outline: none;
          margin-bottom: 16px;
          transition: border-color 0.2s;
        }
        .modal-input:focus { border-color: var(--accent); }

        .modal-actions { display: flex; gap: 10px; }

        .btn-primary {
          flex: 1;
          background: var(--accent);
          border: none;
          border-radius: 10px;
          color: #000;
          padding: 12px;
          font-size: 0.9rem;
          font-weight: 700;
          cursor: pointer;
          font-family: 'Space Mono', monospace;
          transition: opacity 0.2s;
        }
        .btn-primary:hover { opacity: 0.85; }

        .btn-ghost {
          background: transparent;
          border: 1px solid var(--border);
          border-radius: 10px;
          color: var(--muted);
          padding: 12px 16px;
          font-size: 0.9rem;
          cursor: pointer;
          font-family: 'Space Mono', monospace;
          transition: all 0.2s;
        }
        .btn-ghost:hover { border-color: var(--text); color: var(--text); }

        /* CHAT */
        .chat-screen {
          width: 100%;
          max-width: 720px;
          height: 100vh;
          display: flex;
          flex-direction: column;
          padding: 0;
        }

        .chat-header {
          padding: 20px 24px 16px;
          border-bottom: 1px solid var(--border);
          display: flex;
          align-items: center;
          gap: 12px;
          flex-shrink: 0;
          background: var(--bg);
          position: sticky;
          top: 0;
          z-index: 10;
        }

        .back-btn {
          background: transparent;
          border: 1px solid var(--border);
          color: var(--muted);
          width: 36px;
          height: 36px;
          border-radius: 10px;
          cursor: pointer;
          font-size: 1rem;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.2s;
          flex-shrink: 0;
        }
        .back-btn:hover { border-color: var(--text); color: var(--text); }

        .header-info { flex: 1 }
        .header-module {
          font-size: 1rem;
          font-weight: 700;
        }
        .header-status {
          font-size: 0.75rem;
          color: var(--muted);
          font-family: 'Space Mono', monospace;
        }

        .end-btn {
          background: rgba(239, 68, 68, 0.1);
          border: 1px solid rgba(239, 68, 68, 0.3);
          color: #EF4444;
          padding: 8px 14px;
          border-radius: 10px;
          cursor: pointer;
          font-size: 0.8rem;
          font-family: 'Space Mono', monospace;
          transition: all 0.2s;
          flex-shrink: 0;
        }
        .end-btn:hover:not(:disabled) { background: rgba(239,68,68,0.2); }
        .end-btn:disabled { opacity: 0.4; cursor: not-allowed; }

        .chat-messages {
          flex: 1;
          overflow-y: auto;
          padding: 24px;
          display: flex;
          flex-direction: column;
          gap: 16px;
          scrollbar-width: thin;
          scrollbar-color: var(--border) transparent;
        }

        .message {
          display: flex;
          gap: 12px;
          max-width: 85%;
          animation: fadeUp 0.3s ease;
        }

        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .message.user {
          align-self: flex-end;
          flex-direction: row-reverse;
        }

        .avatar {
          width: 36px;
          height: 36px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 1rem;
          flex-shrink: 0;
          background: var(--surface);
          border: 1px solid var(--border);
        }

        .msg-bubble {
          padding: 12px 16px;
          border-radius: 14px;
          font-size: 0.92rem;
          line-height: 1.65;
        }

        .message.assistant .msg-bubble {
          background: var(--surface);
          border: 1px solid var(--border);
          border-top-left-radius: 4px;
        }

        .message.user .msg-bubble {
          background: var(--accent);
          color: #000;
          border-top-right-radius: 4px;
          font-weight: 500;
        }

        .typing-indicator {
          display: flex;
          gap: 5px;
          padding: 14px 18px;
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 14px;
          border-top-left-radius: 4px;
          width: fit-content;
        }

        .typing-indicator span {
          width: 7px;
          height: 7px;
          background: var(--muted);
          border-radius: 50%;
          animation: bounce 1.2s infinite;
        }
        .typing-indicator span:nth-child(2) { animation-delay: 0.2s; }
        .typing-indicator span:nth-child(3) { animation-delay: 0.4s; }

        @keyframes bounce {
          0%, 60%, 100% { transform: translateY(0); }
          30% { transform: translateY(-6px); }
        }

        .analysis-card {
          background: linear-gradient(135deg, rgba(78,205,196,0.06), rgba(167,139,250,0.06));
          border: 1px solid rgba(167,139,250,0.2);
          border-radius: var(--radius);
          padding: 20px;
          margin-top: 4px;
        }

        .analysis-title {
          font-size: 1rem;
          font-weight: 700;
          margin-bottom: 16px;
          background: linear-gradient(135deg, #4ECDC4, #A78BFA);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }

        .analysis-section {
          margin-bottom: 14px;
        }

        .analysis-label {
          font-size: 0.78rem;
          font-family: 'Space Mono', monospace;
          color: var(--muted);
          margin-bottom: 6px;
          letter-spacing: 0.05em;
        }

        .analysis-text {
          font-size: 0.88rem;
          line-height: 1.65;
          color: var(--text);
        }

        .analysis-text.highlight {
          color: #A78BFA;
          font-weight: 700;
        }

        .chat-input-area {
          padding: 16px 24px 24px;
          border-top: 1px solid var(--border);
          flex-shrink: 0;
          background: var(--bg);
        }

        .input-row {
          display: flex;
          gap: 10px;
          align-items: flex-end;
        }

        .chat-input {
          flex: 1;
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 14px;
          color: var(--text);
          padding: 13px 16px;
          font-size: 0.92rem;
          font-family: 'Noto Serif SC', serif;
          outline: none;
          resize: none;
          min-height: 48px;
          max-height: 120px;
          line-height: 1.5;
          transition: border-color 0.2s;
        }
        .chat-input:focus { border-color: rgba(78,205,196,0.4); }
        .chat-input::placeholder { color: var(--muted); }

        .send-btn {
          background: var(--accent);
          border: none;
          color: #000;
          width: 48px;
          height: 48px;
          border-radius: 14px;
          cursor: pointer;
          font-size: 1.1rem;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.2s;
          flex-shrink: 0;
        }
        .send-btn:hover:not(:disabled) { opacity: 0.85; transform: scale(1.05); }
        .send-btn:disabled { opacity: 0.4; cursor: not-allowed; }

        .input-hint {
          font-size: 0.72rem;
          color: var(--muted);
          font-family: 'Space Mono', monospace;
          margin-top: 8px;
          text-align: center;
        }

        @media (max-width: 480px) {
          .home { padding: 40px 16px 32px; }
          .module-card { padding: 18px 20px; }
          .chat-messages { padding: 16px; }
          .chat-input-area { padding: 12px 16px 20px; }
          .message { max-width: 92%; }
        }
      `}</style>

      <div className="app">
        {/* KEY MODAL */}
        {showKeyInput && (
          <div className="modal-overlay" onClick={() => setShowKeyInput(false)}>
            <div className="modal" onClick={e => e.stopPropagation()}>
              <div className="modal-title">🔑 设置 API Key</div>
              <div className="modal-desc">
                请输入你的 Groq API Key。<br/>
                Key 将保存在本地浏览器中，不会上传到服务器。
              </div>
              <input
                className="modal-input"
                type="password"
                placeholder="gsk_..."
                value={apiKey}
                onChange={e => setApiKey(e.target.value)}
                onKeyDown={e => e.key === "Enter" && saveKey()}
                autoFocus
              />
              <div className="modal-actions">
                <button className="btn-ghost" onClick={() => setShowKeyInput(false)}>取消</button>
                <button className="btn-primary" onClick={saveKey}>保存并开始</button>
              </div>
            </div>
          </div>
        )}

        {/* HOME SCREEN */}
        {screen === "home" && (
          <div className="home">
            <div className="logo-area">
              <span className="logo-icon">🎙️</span>
              <div className="logo-title">表达能力训练营</div>
              <div className="logo-sub">AI 驱动的沟通能力训练平台</div>
            </div>

            <div className="notice">
              ⚠️ AI 可能会犯错，训练内容仅供练习使用，不构成专业建议
            </div>

            <div className="module-grid">
              {Object.entries(MODULES).map(([key, mod]) => (
                <div
                  key={key}
                  className={`module-card ${key}`}
                  onClick={() => startModule(key)}
                >
                  <div className="module-icon">{mod.icon}</div>
                  <div className="module-info">
                    <div className="module-name" style={{ color: mod.color }}>{mod.label}</div>
                    <div className="module-desc">{mod.desc}</div>
                  </div>
                  <div className="module-arrow">→</div>
                </div>
              ))}
            </div>

            <button className="key-btn" onClick={() => setShowKeyInput(true)}>
              🔑 设置 / 更新 API Key
            </button>
          </div>
        )}

        {/* CHAT SCREEN */}
        {screen === "chat" && mod && (
          <div className="chat-screen">
            <div className="chat-header">
              <button className="back-btn" onClick={() => setScreen("home")}>←</button>
              <div className="header-info">
                <div className="header-module">
                  {mod.icon} {mod.label}
                </div>
                <div className="header-status">
                  {messages.length > 0
                    ? `${Math.floor(messages.length / 2)} 轮对话`
                    : "训练中..."}
                </div>
              </div>
              <button
                className="end-btn"
                disabled={loading || messages.length === 0}
                onClick={endTraining}
              >
                结束训练
              </button>
            </div>

            <div className="chat-messages">
              {messages.map((msg, i) => (
                <div key={i} className={`message ${msg.role}`}>
                  <div className="avatar">
                    {msg.role === "assistant" ? mod.icon : "🙋"}
                  </div>
                  <div>
                    <div className="msg-bubble">{msg.content}</div>
                    {msg.isEnd && analysisResult && (
                      <AnalysisCard analysis={analysisResult} />
                    )}
                  </div>
                </div>
              ))}
              {loading && (
                <div className="message assistant">
                  <div className="avatar">{mod.icon}</div>
                  <TypingIndicator />
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            <div className="chat-input-area">
              <div className="input-row">
                <textarea
                  ref={inputRef}
                  className="chat-input"
                  placeholder="输入你的回复..."
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  disabled={loading}
                  rows={1}
                />
                <button className="send-btn" onClick={sendMessage} disabled={loading || !input.trim()}>
                  ↑
                </button>
              </div>
              <div className="input-hint">Enter 发送 · Shift+Enter 换行</div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}