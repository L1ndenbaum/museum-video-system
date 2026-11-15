import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { ArrowRight, ArrowLeft, Eye, EyeOff } from "lucide-react";
import * as accountApi from "@/entities/account";
import { errorMessage } from "@/shared/lib/file";
import { leaveAccountPage, workbenchTarget } from "@/shared/lib/session";
import BrandMark from "@/shared/ui/brand-mark";
import { inputClass, primaryButton } from "@/shared/ui/primitives";

export default function AuthPage({ register = false }: { register?: boolean }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = workbenchTarget(params.get("next"));
  const [username, setUsername] = useState<string>(location.state?.username ?? "");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const action = useMutation({
    mutationFn: () =>
      (register ? accountApi.requestRegister : accountApi.requestLogin)({
        body: { username, password },
      }),
    onSuccess: (account) => {
      if (register)
        navigate("/login" + location.search, {
          replace: true,
          state: { username: account.username, registered: true },
        });
      else leaveAccountPage(next);
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action.isPending) action.mutate();
  }
  return (
    <main className="grid min-h-dvh bg-background lg:grid-cols-[1fr_1.15fr]">
      <section className="flex min-h-dvh flex-col px-6 py-6 sm:px-12 lg:px-16">
        <Link to="/" aria-label="藏知首页" className="w-fit">
          <BrandMark />
        </Link>
        <div className="mx-auto my-auto w-full max-w-sm py-12">
          <h1 className="font-heading text-3xl text-foreground">
            {register ? "注册账号" : "登录工作台"}
          </h1>
          <p className="mb-8 mt-3 text-sm text-muted-foreground">
            {register ? "创建账号后，可登录藏知管理馆藏影像。" : "使用藏知账号进入馆藏影像工作台。"}
          </p>
          {!register && location.state?.registered && (
            <output className="mb-5 block border-l-2 border-notice/40 pl-3 text-sm">
              账号已创建，请输入密码登录。
            </output>
          )}
          <form onSubmit={submit} className="space-y-5">
            <label className="block text-sm">
              用户名
              <input
                className={inputClass + " mt-2"}
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                minLength={3}
                maxLength={32}
                pattern="[A-Za-z0-9_]+"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
              {register && (
                <span className="mt-1 block text-xs text-muted-foreground">
                  3–32 位字母、数字或下划线，忽略大小写。
                </span>
              )}
            </label>
            <div>
              <label className="block text-sm" htmlFor="password">
                密码
              </label>
              <div className="relative mt-2">
                <input
                  id="password"
                  className={inputClass + " pr-12"}
                  name="password"
                  type={visible ? "text" : "password"}
                  autoComplete={register ? "new-password" : "current-password"}
                  required
                  minLength={8}
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  aria-label={visible ? "隐藏密码" : "显示密码"}
                  className="absolute inset-y-0 right-3 text-muted-foreground"
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              {register && (
                <p className="mt-1 text-xs text-muted-foreground">使用 8–128 个字符。</p>
              )}
            </div>
            {action.isError && (
              <p role="alert" className="text-sm text-primary">
                {errorMessage(action.error)}
              </p>
            )}
            <button
              disabled={action.isPending}
              className={primaryButton + " w-full justify-between py-3"}
              type="submit"
            >
              {action.isPending ? "正在提交…" : register ? "创建账号" : "登录"}
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          </form>
          <p className="mt-6 text-sm text-muted-foreground">
            {register ? "已有账号？" : "还没有账号？"}{" "}
            <Link
              className="text-primary underline underline-offset-4"
              to={(register ? "/login" : "/register") + location.search}
            >
              {register ? "前往登录" : "注册账号"}
            </Link>
          </p>
        </div>
        <Link className="inline-flex w-fit items-center gap-2 text-xs text-muted-foreground" to="/">
          <ArrowLeft size={14} aria-hidden="true" />
          返回首页
        </Link>
      </section>
      <div className="relative hidden bg-inverse lg:block">
        <img
          alt=""
          className="absolute inset-0 size-full object-cover"
          src="/images/prototype/85e7a4cd5f5e5a3c.jpg"
        />
      </div>
    </main>
  );
}
