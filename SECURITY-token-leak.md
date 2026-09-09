# ⚠️ 重要安全提醒

你在聊天里发了一个 GitHub Personal Access Token：

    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

**这条消息**会留在 IDE 的聊天历史 / 终端历史 / Trae 的客户端日志 / 任何抓屏工具上。
这个 token 拥有者**是你本人**（owner: sapsapshen/MyMAIC），所以最坏情况是别人能 push 到你自己的仓库。
但如果**别的项目**也用了同把 token（最常见：脚本里 hard-code），泄漏后别人能读/写那 5 个项目。

## 你必须立刻做的

1. 打开 https://github.com/settings/tokens
2. 找到以 `ghp_44Sb1Sl...` 开头的 token（开头那几个字符可对照）
3. **Delete / Revoke** 这个 token
4. 如果是 fine-grained，勾掉 "I understand that deleting this token will break any applications using it"
5. 如果你只用来 push 到 sapsapshen/MyMAIC，重新创建一个 **fine-grained** token，限定：
   - Resource owner: `sapsapshen`
   - Repository access: `MyMAIC` only
   - Repository permissions: `Contents: Read and Write` only
   - 名字: `mymaic-ubuntu-push`（方便你日后识别）
   - **Expiration: 30 days**（强制短寿命）
6. 把新 token 存到 `~/.config/gh/hosts.yml` (gh CLI 模式) 或 `~/.git-credentials` (HTTPS 模式) 或系统钥匙串，**不要再贴进聊天框**
