const AI_STORAGE_KEY = 'hirekit_ai_config';

const AI_PROVIDERS = {
  zhipu: {
    id: 'zhipu',
    name: '智谱 GLM（推荐小白 · 有免费模型）',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4-flash',
    keyUrl: 'https://open.bigmodel.cn/usercenter/apikeys',
    tip: '国内直连无需科学上网，glm-4-flash 长期免费或极低成本，注册即送体验额度。'
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek（中文理解强 · 1元用很久）',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    tip: '国内直连，生成 JD、分析面试纪要质量极高；充值 1~10 元即可用数百次。'
  },
  qwen: {
    id: 'qwen',
    name: '阿里云通义千问（百炼平台）',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    keyUrl: 'https://bailian.console.aliyun.com/',
    tip: '阿里云百炼提供新人免费 Token 额度，适合企业合规采购。'
  },
  moonshot: {
    id: 'moonshot',
    name: 'Kimi / Moonshot（长文本简历强）',
    baseUrl: 'https://api.moonshot.cn/v1',
    model: 'moonshot-v1-8k',
    keyUrl: 'https://platform.moonshot.cn/console/api-keys',
    tip: '擅长一次性读取超长 PDF 简历与多页面试记录。'
  },
  custom: {
    id: 'custom',
    name: '自定义 / 企业内网模型（OpenAI 兼容）',
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen2.5:7b',
    keyUrl: '',
    tip: '支持企业私有化 Ollama、vLLM、OneAPI 或 OpenAI 官方接口。'
  }
};

function getAiConfig() {
  try {
    const raw = localStorage.getItem(AI_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        provider: parsed.provider || 'zhipu',
        baseUrl: String(parsed.baseUrl || AI_PROVIDERS.zhipu.baseUrl).trim(),
        model: String(parsed.model || AI_PROVIDERS.zhipu.model).trim(),
        apiKey: String(parsed.apiKey || '').trim()
      };
    }
  } catch {}
  return {
    provider: 'zhipu',
    baseUrl: AI_PROVIDERS.zhipu.baseUrl,
    model: AI_PROVIDERS.zhipu.model,
    apiKey: ''
  };
}

function saveAiConfig(cfg) {
  try {
    localStorage.setItem(AI_STORAGE_KEY, JSON.stringify({
      provider: cfg.provider || 'zhipu',
      baseUrl: String(cfg.baseUrl || '').trim(),
      model: String(cfg.model || '').trim(),
      apiKey: String(cfg.apiKey || '').trim()
    }));
  } catch {}
}

function isAiReady() {
  const cfg = getAiConfig();
  return Boolean(cfg.baseUrl && cfg.model && (cfg.apiKey || cfg.provider === 'custom'));
}

function aiStatusLabel() {
  const cfg = getAiConfig();
  if (!isAiReady()) return '🤖 AI 助手 / 教程';
  const p = AI_PROVIDERS[cfg.provider];
  return '🤖 AI 已连 · ' + (p ? p.id.toUpperCase() : '自定义');
}

async function callAiChat(systemPrompt, userPrompt, opts = {}) {
  const cfg = getAiConfig();
  if (!cfg.baseUrl || !cfg.model || (!cfg.apiKey && cfg.provider !== 'custom')) {
    throw new Error('尚未配置 AI 模型 Key，请先点击「🤖 AI 助手 / 教程」完成 1 分钟配置。');
  }
  const url = cfg.baseUrl.replace(/\/+$/, '') + '/chat/completions';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs || 45000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(cfg.apiKey ? {'Authorization': 'Bearer ' + cfg.apiKey} : {})
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature: opts.temperature ?? 0.4,
        messages: [
          {role: 'system', content: systemPrompt},
          {role: 'user', content: userPrompt}
        ]
      })
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      if (res.status === 401 || res.status === 403) {
        throw new Error('API Key 无效或未开通对应模型权限（HTTP ' + res.status + '），请核对 Key 是否复制完整。');
      }
      if (res.status === 402 || res.status === 429) {
        throw new Error('当前账号余额不足或调用太频繁（HTTP ' + res.status + '），可更换智谱免费模型或充值后重试。');
      }
      throw new Error('AI 接口返回异常（HTTP ' + res.status + '）：' + errText.slice(0, 120));
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) throw new Error('AI 返回内容为空，请重试。');
    return String(content).trim();
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('AI 响应超时（超过 45 秒），请稍后重试或缩短输入文本。');
    }
    if (/Failed to fetch|NetworkError|Load failed/i.test(String(err?.message || ''))) {
      throw new Error('无法直连该接口（可能是网络断开或接口不支持浏览器跨域 CORS）。建议换用「智谱 GLM / DeepSeek」，或使用「📋 复制 Prompt → 免费网页版 AI」。');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function parseAiJson(text) {
  const cleaned = String(text || '').trim();
  const block = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = block ? block[1].trim() : cleaned;
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return JSON.parse(raw.slice(start, end + 1)); } catch {}
  }
  return null;
}

function openAiSetupDialog(initialTab = 'api') {
  const cfg = getAiConfig();
  const p = AI_PROVIDERS[cfg.provider] || AI_PROVIDERS.zhipu;
  const providerOpts = Object.values(AI_PROVIDERS).map(item =>
    '<option value="' + esc(item.id) + '"' + (item.id === cfg.provider ? ' selected' : '') + '>' + esc(item.name) + '</option>'
  ).join('');

  openDialog(
    '🤖 AI 招聘助手配置 & HR 小白使用教程',
    '<p class="muted compact">HireKit 支持 <strong>两种方式</strong> 驱动全流程招聘：既可以花 1 分钟接上大模型在工作台内 <strong>一键生成</strong>，也可以 <strong>零配置、不花一分钱</strong> 配合网页版 AI 使用。</p>' +
    '<div class="tabs" id="ai-guide-tabs" style="margin:12px 0">' +
      '<button type="button" class="tab ' + (initialTab === 'api' ? 'selected' : '') + '" data-ai-tab="api">方式一：1 分钟直连 AI（一键生成）</button>' +
      '<button type="button" class="tab ' + (initialTab === 'free' ? 'selected' : '') + '" data-ai-tab="free">方式二：不配 API 怎么用（零成本网页版）</button>' +
    '</div>' +

    '<div id="ai-pane-api" style="' + (initialTab === 'api' ? '' : 'display:none') + '">' +
      '<div class="info-banner" style="margin-bottom:12px">' +
        '<div><strong>📘 小白 3 步上手教程（完全不用懂代码）：</strong><br>' +
        '1️⃣ 点击下方「去官网获取 Key」注册账号（推荐 <strong>智谱 GLM-4-Flash</strong> 免费额度，或 <strong>DeepSeek</strong> 充 1 元可用很久）；<br>' +
        '2️⃣ 在服务商页面点「创建新的 API Key」并复制那串以 <code>sk-</code> 或字符开头的密钥；<br>' +
        '3️⃣ 粘贴到下方输入框，点 <strong>「🔌 测试连接并保存」</strong>，之后全流程 7 个步骤都会解锁「✨ AI 一键生成」按钮！</div>' +
      '</div>' +
      '<form id="ai-setup-form" class="blockgap">' +
        '<div class="form-grid">' +
          '<label class="field wide"><span>第 1 步 · 选择 AI 服务商（自动填好地址与模型）</span><select name="provider" id="ai-provider-select">' + providerOpts + '</select></label>' +
          '<div class="field wide"><span class="meta" id="ai-provider-tip">' + esc(p.tip) + (p.keyUrl ? ' 👉 <a href="' + esc(p.keyUrl) + '" target="_blank" rel="noopener noreferrer">点此前往官网免费/低价获取 API Key ↗</a>' : '') + '</span></div>' +
          '<label class="field wide"><span>第 2 步 · 粘贴你的 API Key（仅存本机浏览器，不上传第三方）</span><input name="apiKey" type="password" placeholder="粘贴 sk-... 或服务商提供的 API Key" value="' + esc(cfg.apiKey) + '"></label>' +
          '<label class="field"><span>接口地址（Base URL，一般不用改）</span><input name="baseUrl" required value="' + esc(cfg.baseUrl) + '"></label>' +
          '<label class="field"><span>模型名称（Model）</span><input name="model" required value="' + esc(cfg.model) + '"></label>' +
        '</div>' +
        '<p class="meta" id="ai-test-status" style="min-height:20px"></p>' +
        '<div class="form-actions">' +
          '<button type="button" class="btn" data-cmd="close">关闭</button>' +
          '<button type="button" class="btn" id="ai-clear-btn">清空 Key</button>' +
          '<button type="button" class="btn" id="ai-test-btn">🔌 测试连接</button>' +
          '<button type="submit" class="btn primary">保存配置</button>' +
        '</div>' +
      '</form>' +
    '</div>' +

    '<div id="ai-pane-free" style="' + (initialTab === 'free' ? '' : 'display:none') + '">' +
      '<div class="info-banner" style="margin-bottom:12px">' +
        '<div><strong>💡 不想申请 API Key / 公司内网限制怎么完成不同企业、不同岗位的招聘？</strong><br>' +
        'HireKit 的 7 个步骤全部内置了<strong>结构化提示词（Prompt）生成器</strong>，结合你选的「行业 + 岗位 + 候选人信息」自动拼好专业指令，零成本配合任意免费网页 AI 即可完成：</div>' +
      '</div>' +
      '<dl class="detail-grid">' +
        '<dt>Step 1 · 点复制按钮</dt><dd>在任意步骤（如 需求发掘 / JD生成 / 简历初筛 / 面试纪要）点击 <strong>「📋 复制 AI Prompt」</strong>。</dd>' +
        '<dt>Step 2 · 粘到网页 AI</dt><dd>打开任意免费网页 AI（无需配置）：<br>' +
          '👉 <a href="https://www.doubao.com/" target="_blank" rel="noopener noreferrer">豆包网页版 ↗</a> · ' +
          '<a href="https://kimi.moonshot.cn/" target="_blank" rel="noopener noreferrer">Kimi 智能助手 ↗</a> · ' +
          '<a href="https://chat.deepseek.com/" target="_blank" rel="noopener noreferrer">DeepSeek 网页版 ↗</a> · ' +
          '<a href="https://tongyi.aliyun.com/" target="_blank" rel="noopener noreferrer">通义千问 ↗</a><br>' +
          '按 <code>Ctrl + V</code> 粘贴发送即可获得针对贵司该岗位的定制输出。</dd>' +
        '<dt>Step 3 · 粘回工作台</dt><dd>把 AI 生成的 JD、面试题或评估结论粘回 HireKit 对应文本框，继续使用本地红线合规自查、四维评分卡和候选人库管理。</dd>' +
        '<dt>无网/纯本地兜底</dt><dd>在 Step 0 顶部点击 <strong>「＋ 新建岗位」</strong>，填入贵司岗位的核心关键词与薪资带宽，即使完全不用 AI，工作台也会按你的关键词自动生成 JD 模板、布尔搜索式与简历关键词命中率。</dd>' +
      '</dl>' +
      '<div class="form-actions"><button type="button" class="btn primary" data-cmd="close">明白了，开始使用</button></div>' +
    '</div>'
  );

  document.querySelectorAll('[data-ai-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.aiTab;
      document.querySelectorAll('[data-ai-tab]').forEach(x => x.classList.toggle('selected', x.dataset.aiTab === tab));
      document.querySelector('#ai-pane-api').style.display = tab === 'api' ? '' : 'none';
      document.querySelector('#ai-pane-free').style.display = tab === 'free' ? '' : 'none';
    });
  });

  const form = document.querySelector('#ai-setup-form');
  const statusEl = document.querySelector('#ai-test-status');
  const providerSel = document.querySelector('#ai-provider-select');

  providerSel?.addEventListener('change', () => {
    const next = AI_PROVIDERS[providerSel.value] || AI_PROVIDERS.zhipu;
    form.elements.baseUrl.value = next.baseUrl;
    form.elements.model.value = next.model;
    const tipEl = document.querySelector('#ai-provider-tip');
    if (tipEl) {
      tipEl.innerHTML = esc(next.tip) + (next.keyUrl ? ' 👉 <a href="' + esc(next.keyUrl) + '" target="_blank" rel="noopener noreferrer">点此前往官网免费/低价获取 API Key ↗</a>' : '');
    }
  });

  const readForm = () => ({
    provider: form.elements.provider.value,
    baseUrl: form.elements.baseUrl.value.trim(),
    model: form.elements.model.value.trim(),
    apiKey: form.elements.apiKey.value.trim()
  });

  document.querySelector('#ai-clear-btn')?.addEventListener('click', () => {
    form.elements.apiKey.value = '';
    saveAiConfig({...readForm(), apiKey: ''});
    statusEl.textContent = '已清空本机保存的 API Key。';
    render();
  });

  document.querySelector('#ai-test-btn')?.addEventListener('click', async () => {
    const next = readForm();
    saveAiConfig(next);
    statusEl.style.color = 'var(--muted)';
    statusEl.textContent = '正在向 ' + next.model + ' 发送测试请求...';
    try {
      const reply = await callAiChat('你是招聘工作台测试助手，请简短回复。', '请只回复：连接成功', {timeoutMs: 20000});
      statusEl.style.color = 'var(--green)';
      statusEl.textContent = '✅ 连接成功！模型回复：' + reply.slice(0, 60);
      render();
    } catch (err) {
      statusEl.style.color = 'var(--red)';
      statusEl.textContent = '❌ 连接失败：' + err.message;
    }
  });

  form?.addEventListener('submit', e => {
    e.preventDefault();
    saveAiConfig(readForm());
    closeDialog();
    render();
    notify(isAiReady() ? 'AI 助手配置已保存，全流程已解锁「✨ AI 一键生成」' : '已保存配置（未填写 Key 时可使用零成本网页版 AI）');
  });
}
