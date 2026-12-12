export type UserMessageAction = "login" | "retry" | "refresh" | "home";

export type UserMessage = {
  title: string;
  action: UserMessageAction;
};

const messages: Partial<Record<number, UserMessage>> = {
  401: { title: "登录状态已失效", action: "login" },
  404: { title: "没有找到这条新闻", action: "home" },
  409: { title: "数据状态已发生变化", action: "refresh" },
  422: { title: "请检查填写内容", action: "refresh" },
  500: { title: "服务出现异常", action: "retry" },
  503: { title: "服务暂时不可用", action: "retry" },
};

export function userMessageForStatus(status: number): UserMessage {
  return messages[status] ?? { title: "请求未完成", action: "retry" };
}
