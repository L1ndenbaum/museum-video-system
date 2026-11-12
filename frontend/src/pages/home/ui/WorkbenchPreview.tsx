export default function WorkbenchPreview() {
  return (
    <div className="w-full overflow-hidden rounded border border-background-300 bg-background-50 shadow-[0_18px_50px_-32px_rgba(26,24,20,0.5)]">
      <div className="flex items-center gap-2 border-b border-background-200 bg-background-100 px-4 py-2.5">
        <span className="h-2 w-2 rounded-full bg-secondary-400" />
        <span className="h-2 w-2 rounded-full bg-accent-400" />
        <span className="h-2 w-2 rounded-full bg-primary-400" />
        <p className="ml-2 font-label text-[11px] tracking-[0.16em] text-foreground-500">
          CANGZHI · WORKBENCH
        </p>
        <span className="ml-auto rounded border border-background-300 bg-background-50 px-1.5 py-0.5 text-[10px] text-foreground-500">
          中国国家博物馆
        </span>
      </div>

      <div className="flex">
        <div className="hidden w-[112px] shrink-0 flex-col gap-1 bg-foreground-950 px-2 py-3 sm:flex">
          {[
            { label: "概览", icon: "ri-dashboard-line", active: false },
            { label: "媒资库", icon: "ri-film-line", active: false },
            { label: "编目台", icon: "ri-file-text-line", active: true },
            { label: "知识体系", icon: "ri-node-tree", active: false },
            { label: "应用市场", icon: "ri-store-2-line", active: false },
          ].map((item) => (
            <div
              key={item.label}
              className={`flex items-center gap-1.5 rounded px-1.5 py-1.5 text-[10px] ${
                item.active ? "bg-background-50/10 text-background-50" : "text-background-50/45"
              }`}
            >
              <i aria-hidden="true" className={`${item.icon} text-[11px] leading-none`} />
              <span className="whitespace-nowrap">{item.label}</span>
            </div>
          ))}
          <div className="mt-auto rounded border border-background-50/10 p-1.5">
            <p className="text-[8px] text-background-50/40">存储用量</p>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-background-50/15">
              <div className="h-full w-[54%] rounded-full bg-primary-400" />
            </div>
          </div>
        </div>

        <div className="min-w-0 flex-1 bg-background-100 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-heading text-[13px] text-foreground-950">AI 编目工作台</p>
              <p className="mt-0.5 text-[9px] text-foreground-500">
                第一讲｜爵、斝、盉：青铜酒器的礼制分野
              </p>
            </div>
            <span className="rounded-full border border-accent-300 bg-accent-50 px-1.5 py-0.5 text-[9px] text-accent-900">
              待审校
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-[1.15fr_1fr] gap-2">
            <div className="overflow-hidden rounded-lg border border-background-300 bg-foreground-950">
              <div className="relative">
                <img
                  src="/images/prototype/a5150600156ba87e.jpg"
                  alt="编目台视频画面预览"
                  title="藏知编目台视频画面预览"
                  className="h-[78px] w-full object-cover object-top opacity-90"
                />
                <span className="absolute inset-x-1.5 bottom-1.5 h-1 overflow-hidden rounded-full bg-background-50/25">
                  <span className="block h-full w-[38%] rounded-full bg-accent-400" />
                </span>
              </div>
              <div className="px-2 py-1.5">
                <div className="flex gap-1">
                  {["第 1 段", "第 2 段", "第 3 段"].map((seg, index) => (
                    <span
                      key={seg}
                      className={`rounded px-1 py-0.5 text-[8px] ${
                        index === 1
                          ? "bg-accent-500/20 text-accent-200"
                          : "bg-background-50/5 text-background-50/40"
                      }`}
                    >
                      {seg}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-background-300 bg-background-50">
              <div className="border-b border-background-200 px-2 py-1.5">
                <p className="text-[9px] text-foreground-500">逐字稿 · 10 段</p>
              </div>
              <div className="divide-y divide-background-200">
                {[
                  { time: "00:00:41", text: "盖沿饰一周饕贴纹，两侧出戟…", flag: true },
                  { time: "00:01:18", text: "商代晚期，这类器物多出土于…", flag: false },
                  { time: "00:02:55", text: "铸造时采用分范合铸，圈足内侧…", flag: false },
                ].map((line) => (
                  <div
                    key={line.time}
                    className={`px-2 py-1.5 ${line.flag ? "bg-accent-50/70" : ""}`}
                  >
                    <p className="font-label text-[8px] text-primary-700">{line.time}</p>
                    <p className="mt-0.5 text-[8.5px] leading-relaxed text-foreground-700">
                      {line.text}
                      {line.flag ? (
                        <span className="ml-1 rounded bg-accent-100 px-1 text-[7.5px] text-accent-900">
                          饕餮纹
                        </span>
                      ) : null}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-dashed border-background-300 bg-background-50 px-2 py-1.5">
            <i
              aria-hidden="true"
              className="ri-scissors-cut-line text-[10px] leading-none text-primary-700"
            />
            <p className="text-[8.5px] text-foreground-600">已选 3 段 · 可挂载到 1 个知识点</p>
            <span className="ml-auto rounded bg-primary-600 px-1.5 py-0.5 text-[8px] text-background-50">
              挂载知识点
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
