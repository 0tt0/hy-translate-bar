// 带标签的错误：code 供上层分类（login / upstream / empty / blocked / aborted），status 供文案使用。

export const tagged = (code, message, extra) => Object.assign(new Error(message), { code, ...extra });
