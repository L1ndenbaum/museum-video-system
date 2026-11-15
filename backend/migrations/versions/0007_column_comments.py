"""为已部署的数据库补齐列注释。"""

from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None

comments = {
    "museum_accounts": {
        "id": "账号标识",
        "username": "规范化后的唯一登录名",
        "password_hash": "用于认证的密码哈希",
    },
    "museum_videos": {
        "id": "视频标识",
        "filename": "上传时的原始文件名",
        "content_type": "视频的 MIME 类型",
        "size_bytes": "申报的视频字节数",
        "object_key": "对象存储中的原片键",
        "object_version": "确认入库时锁定的原片版本",
        "status": "上传状态",
        "created_at": "创建上传记录的时间",
        "expires_at": "上传会话截止时间",
        "uploaded_at": "原片确认入库时间",
        "owner_id": "上传账号，早期视频可为空",
        "request_id": "同一账号发起上传的幂等标识",
        "multipart_id": "对象存储的分片上传标识",
        "part_size": "每个非末尾分片的字节数",
    },
    "museum_analysis_jobs": {
        "id": "分析任务标识",
        "video_id": "待分析的视频标识",
        "source_version": "该任务读取的原片版本",
        "pipeline": "分析流程版本",
        "status": "分析任务状态",
        "attempts": "已领取执行的次数",
        "available_at": "允许再次领取任务的时间",
        "lease": "当前执行者的租约令牌",
        "lease_until": "当前租约的截止时间",
        "error": "可向用户展示的失败原因",
        "preview_version": "可播放预览对象的版本",
    },
    "museum_video_segments": {
        "id": "可检索片段标识",
        "job_id": "生成片段的分析任务标识",
        "start_ms": "片段起点，距视频开头的毫秒数",
        "end_ms": "片段终点，距视频开头的毫秒数",
        "frame_times_ms": "关键帧在原视频中的毫秒时间点列表",
        "transcript": "片段的语音转写文本",
        "summary": "片段的编目摘要",
        "category": "片段的编目分类",
        "tags": "片段的编目标签列表",
        "embedding": "用于语义检索的片段向量",
    },
    "museum_sessions": {
        "id": "问答会话 UUIDv7",
        "account_id": "拥有该会话的登录账号标识",
        "title": "会话列表的展示标题",
        "created_at": "首次提问时间",
        "last_activity_at": "最近一轮提问或回答结束时间",
    },
    "museum_turns": {
        "id": "提问的 UUIDv7，也是请求重发时的幂等标识",
        "session_id": "所属问答会话标识",
        "position": "轮次在会话内的顺序，从 1 开始",
        "protocol_version": "用于重建本轮消息的协议版本",
        "status": "轮次的运行或终止状态",
        "error": "面向用户的失败或中断信息",
        "started_at": "轮次创建时间",
        "deadline_at": "超过此时间可回收运行中的轮次",
        "finished_at": "轮次进入终态的时间",
    },
    "museum_turn_items": {
        "id": "流式更新与历史回放共用的消息 UUIDv7",
        "turn_id": "所属问答轮次标识",
        "position": "消息在轮次内的首次出现顺序，从 1 开始",
        "kind": "共享 Agent 协议的消息类型",
        "payload": "该类型的消息快照，工具结果保留返回给模型的原始文本",
    },
    "museum_alembic_version": {"version_num": "本项目已应用的 Alembic 迁移版本"},
}


def upgrade() -> None:
    for table, columns in comments.items():
        for column, comment in columns.items():
            op.alter_column(table, column, comment=comment)


def downgrade() -> None:
    # 业务列的注释也已补入原建表迁移，降级时保留其定义。
    op.alter_column(
        "museum_alembic_version",
        "version_num",
        comment=None,
        existing_comment=comments["museum_alembic_version"]["version_num"],
    )
