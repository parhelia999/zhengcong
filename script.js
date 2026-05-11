(function () {
    'use strict';

    // ========== DOM 元素 ==========
    const apiKeyInput = document.getElementById('apiKey');
    const toggleKeyBtn = document.getElementById('toggleKey');
    const systemPromptInput = document.getElementById('systemPrompt');
    const clearBtn = document.getElementById('clearBtn');
    const chatMessages = document.getElementById('chatMessages');
    const userInput = document.getElementById('userInput');
    const sendBtn = document.getElementById('sendBtn');
    const loadingIndicator = document.getElementById('loadingIndicator');
    const errorMsg = document.getElementById('errorMsg');
    const statusBadge = document.getElementById('statusBadge');

    // ========== 状态 ==========
    let conversationHistory = [];

    const API_CONFIG = {
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
        model: 'qwen3.6-plus',
    };

    // ========== API Key 管理 ==========
    function getApiKey() {
        return apiKeyInput.value.trim();
    }

    function hasApiKey() {
        return getApiKey().length > 0;
    }

    function updateInputState() {
        var ready = hasApiKey();
        userInput.disabled = !ready;
        sendBtn.disabled = !ready;
        if (ready) {
            userInput.placeholder = '输入你的问题...';
        } else {
            userInput.placeholder = '请先在左侧填写 API Key';
        }
    }

    apiKeyInput.addEventListener('input', updateInputState);

    toggleKeyBtn.addEventListener('click', function () {
        var isPassword = apiKeyInput.type === 'password';
        apiKeyInput.type = isPassword ? 'text' : 'password';
        toggleKeyBtn.textContent = isPassword ? '\u{1F648}' : '\u{1F440}';
    });

    // ========== 消息渲染 ==========
    function escapeHtml(text) {
        var div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function formatContent(text) {
        var escaped = escapeHtml(text);
        escaped = escaped.replace(/```(\w*)\n?([\s\S]*?)```/g, function (_, lang, code) {
            return '<pre><code>' + code.trim() + '</code></pre>';
        });
        escaped = escaped.replace(/`([^`]+)`/g, '<code>$1</code>');
        escaped = escaped.replace(/\n/g, '<br>');
        return escaped;
    }

    function addMessage(role, content) {
        var div = document.createElement('div');
        div.className = 'message ' + role;

        var avatar = document.createElement('div');
        avatar.className = 'avatar';
        avatar.textContent = role === 'user' ? '\u{1F464}' : '\u{1F916}';

        var body = document.createElement('div');
        body.className = 'content';
        body.innerHTML = formatContent(content);

        div.appendChild(avatar);
        div.appendChild(body);
        chatMessages.appendChild(div);
        scrollToBottom();
    }

    function removeWelcome() {
        var welcome = chatMessages.querySelector('.welcome-msg');
        if (welcome) welcome.remove();
    }

    function scrollToBottom() {
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    // ========== 状态提示 ==========
    function showLoading(show) {
        loadingIndicator.classList.toggle('hidden', !show);
        if (show) {
            statusBadge.textContent = '生成中...';
            statusBadge.className = 'badge loading';
        } else {
            statusBadge.textContent = '就绪';
            statusBadge.className = 'badge';
        }
    }

    function showError(msg) {
        errorMsg.textContent = msg;
        errorMsg.classList.remove('hidden');
        statusBadge.textContent = '错误';
        statusBadge.className = 'badge error';
        setTimeout(function () {
            errorMsg.classList.add('hidden');
            if (hasApiKey()) {
                statusBadge.textContent = '就绪';
                statusBadge.className = 'badge';
            }
        }, 8000);
    }

    // ========== API 调用 ==========
    function callLLM(messages) {
        var apiKey = getApiKey();
        if (!apiKey) {
            showError('请先填写 API Key');
            return Promise.reject(new Error('No API Key'));
        }

        return fetch(API_CONFIG.baseUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + apiKey,
            },
            body: JSON.stringify({
                model: API_CONFIG.model,
                messages: messages,
                temperature: 0.7,
                max_tokens: 2048,
            }),
        }).then(function (response) {
            if (!response.ok) {
                return response.json().then(function (err) {
                    var msg = err.message || err.error || response.statusText;
                    throw new Error('API 错误 (' + response.status + '): ' + msg);
                }).catch(function (e) {
                    if (e.message && e.message.indexOf('API 错误') === 0) throw e;
                    throw new Error('请求失败 (' + response.status + '): ' + response.statusText);
                });
            }
            return response.json();
        }).then(function (data) {
            if (!data.choices || !data.choices[0] || !data.choices[0].message) {
                throw new Error('API 返回格式异常');
            }
            return data.choices[0].message.content;
        });
    }

    // ========== 发送消息 ==========
    function sendMessage() {
        var content = userInput.value.trim();
        if (!content || !hasApiKey()) return;

        userInput.value = '';
        userInput.style.height = 'auto';
        removeWelcome();
        hideError();

        // 构建消息列表
        var systemPrompt = systemPromptInput.value.trim();
        var messages = [];
        if (systemPrompt) {
            messages.push({ role: 'system', content: systemPrompt });
        }
        messages = messages.concat(conversationHistory);
        messages.push({ role: 'user', content: content });

        // 显示用户消息
        addMessage('user', content);

        // 调用 API
        showLoading(true);
        sendBtn.disabled = true;
        userInput.disabled = true;

        callLLM(messages).then(function (reply) {
            addMessage('assistant', reply);
            conversationHistory.push({ role: 'user', content: content });
            conversationHistory.push({ role: 'assistant', content: reply });

            // 限制历史长度防止超过 token 上限
            if (conversationHistory.length > 40) {
                conversationHistory = conversationHistory.slice(-40);
            }
        }).catch(function (err) {
            showError(err.message);
        }).finally(function () {
            showLoading(false);
            sendBtn.disabled = false;
            updateInputState();
            userInput.focus();
        });
    }

    function hideError() {
        errorMsg.classList.add('hidden');
    }

    sendBtn.addEventListener('click', sendMessage);

    userInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });

    // 自动调整输入框高度
    userInput.addEventListener('input', function () {
        userInput.style.height = 'auto';
        userInput.style.height = Math.min(userInput.scrollHeight, 120) + 'px';
    });

    // ========== 清空对话 ==========
    clearBtn.addEventListener('click', function () {
        conversationHistory = [];
        chatMessages.innerHTML = '';
        var welcome = document.createElement('div');
        welcome.className = 'welcome-msg';
        welcome.innerHTML =
            '<div class="welcome-icon">&#129302;</div>' +
            '<h4>对话已清空</h4>' +
            '<p>可以开始新的对话了。</p>';
        chatMessages.appendChild(welcome);
        hideError();
        statusBadge.textContent = '就绪';
        statusBadge.className = 'badge';
        userInput.focus();
    });

    // ========== 初始化 ==========
    updateInputState();
    userInput.focus();
})();
