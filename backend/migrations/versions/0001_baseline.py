"""建立博物馆业务数据库基线。"""

import sqlalchemy as sa
from alembic import op
from pgvector.sqlalchemy import VECTOR
from sqlalchemy.dialects.postgresql import JSONB

revision = "0001_baseline"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")
    op.alter_column(
        "museum_alembic_version", "version_num", comment="本项目已应用的 Alembic 迁移版本"
    )
    _create_accounts()
    _create_videos()
    _create_analysis()
    _create_conversations()


def _create_accounts() -> None:
    op.create_table(
        "museum_accounts",
        sa.Column(
            "id",
            sa.Uuid(),
            primary_key=True,
            server_default=sa.text("uuidv7()"),
            comment="账号标识",
        ),
        sa.Column(
            "username", sa.String(32), nullable=False, unique=True, comment="规范化后的唯一登录名"
        ),
        sa.Column("password_hash", sa.String(255), nullable=False, comment="用于认证的密码哈希"),
    )


def _create_videos() -> None:
    op.create_table(
        "museum_videos",
        sa.Column("id", sa.Uuid(), primary_key=True, comment="视频标识"),
        sa.Column("filename", sa.String(255), nullable=False, comment="上传时的原始文件名"),
        sa.Column("content_type", sa.String(100), nullable=False, comment="视频的 MIME 类型"),
        sa.Column("size_bytes", sa.BigInteger(), nullable=False, comment="申报的视频字节数"),
        sa.Column(
            "object_key", sa.String(512), unique=True, nullable=False, comment="对象存储中的原片键"
        ),
        sa.Column("object_version", sa.String(255), comment="确认入库时锁定的原片版本"),
        sa.Column("status", sa.String(32), nullable=False, comment="上传状态"),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, comment="创建上传记录的时间"
        ),
        sa.Column(
            "expires_at", sa.DateTime(timezone=True), nullable=False, comment="上传会话截止时间"
        ),
        sa.Column("uploaded_at", sa.DateTime(timezone=True), comment="原片确认入库时间"),
        sa.Column("owner_id", sa.Uuid(), comment="上传账号，早期视频可为空"),
        sa.Column("request_id", sa.Uuid(), comment="同一账号发起上传的幂等标识"),
        sa.Column("multipart_id", sa.String(1024), comment="对象存储的分片上传标识"),
        sa.Column("part_size", sa.Integer(), comment="每个非末尾分片的字节数"),
        sa.UniqueConstraint("owner_id", "request_id", name="uq_videos_upload_request"),
    )
    op.create_index("ix_museum_videos_status", "museum_videos", ["status"])
    op.create_index("ix_museum_videos_created_at", "museum_videos", ["created_at"])


def _create_analysis() -> None:
    op.create_table(
        "museum_analysis_jobs",
        sa.Column(
            "id",
            sa.Uuid(),
            primary_key=True,
            server_default=sa.text("uuidv7()"),
            comment="分析任务标识",
        ),
        sa.Column(
            "video_id",
            sa.Uuid(),
            nullable=False,
            comment="待分析的视频标识",
        ),
        sa.Column("source_version", sa.String(255), nullable=False, comment="该任务读取的原片版本"),
        sa.Column("pipeline", sa.String(64), nullable=False, comment="分析流程版本"),
        sa.Column(
            "status", sa.String(16), nullable=False, server_default="queued", comment="分析任务状态"
        ),
        sa.Column(
            "attempts", sa.Integer(), nullable=False, server_default="0", comment="已领取执行的次数"
        ),
        sa.Column(
            "available_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
            comment="允许再次领取任务的时间",
        ),
        sa.Column("lease", sa.Uuid(), comment="当前执行者的租约令牌"),
        sa.Column("lease_until", sa.DateTime(timezone=True), comment="当前租约的截止时间"),
        sa.Column("error", sa.String(255), comment="可向用户展示的失败原因"),
        sa.Column("preview_version", sa.String(255), comment="可播放预览对象的版本"),
        sa.UniqueConstraint("video_id", "source_version", "pipeline"),
    )
    op.create_index("ix_analysis_claim", "museum_analysis_jobs", ["status", "available_at"])
    op.create_table(
        "museum_video_segments",
        sa.Column(
            "id",
            sa.Uuid(),
            primary_key=True,
            server_default=sa.text("uuidv7()"),
            comment="可检索片段标识",
        ),
        sa.Column(
            "job_id",
            sa.Uuid(),
            nullable=False,
            comment="生成片段的分析任务标识",
        ),
        sa.Column("start_ms", sa.Integer(), nullable=False, comment="片段起点，距视频开头的毫秒数"),
        sa.Column("end_ms", sa.Integer(), nullable=False, comment="片段终点，距视频开头的毫秒数"),
        sa.Column(
            "frame_times_ms", sa.JSON(), nullable=False, comment="关键帧在原视频中的毫秒时间点列表"
        ),
        sa.Column("transcript", sa.Text(), nullable=False, comment="片段的语音转写文本"),
        sa.Column("summary", sa.Text(), nullable=False, comment="片段的编目摘要"),
        sa.Column("category", sa.String(32), nullable=False, comment="片段的编目分类"),
        sa.Column("tags", sa.JSON(), nullable=False, comment="片段的编目标签列表"),
        sa.Column("embedding", VECTOR(1024), comment="用于语义检索的片段向量"),
        sa.UniqueConstraint("job_id", "start_ms"),
    )


def _create_conversations() -> None:
    timestamp = sa.DateTime(timezone=True)
    op.create_table(
        "museum_agent_conversations",
        sa.Column(
            "id",
            sa.Uuid(),
            primary_key=True,
            server_default=sa.text("uuidv7()"),
            comment="问答会话 UUIDv7",
        ),
        sa.Column("account_id", sa.Uuid(), nullable=False, comment="拥有该会话的登录账号标识"),
        sa.Column("title", sa.String(80), nullable=False, comment="会话列表的展示标题"),
        sa.Column("created_at", timestamp, nullable=False, comment="首次提问时间"),
        sa.Column(
            "last_activity_at", timestamp, nullable=False, comment="最近一轮提问或回答结束时间"
        ),
    )
    op.create_index(
        "ix_museum_agent_conversations_history",
        "museum_agent_conversations",
        ["account_id", sa.text("last_activity_at DESC"), sa.text("id DESC")],
    )
    op.create_table(
        "museum_agent_runs",
        sa.Column(
            "id", sa.Uuid(), primary_key=True, comment="客户端生成的运行 UUIDv7，重发沿用该幂等标识"
        ),
        sa.Column("conversation_id", sa.Uuid(), nullable=False, comment="所属问答会话标识"),
        sa.Column(
            "position",
            sa.BigInteger(),
            nullable=False,
            comment="本次提问的会话内消息序号，分页游标",
        ),
        sa.Column("status", sa.String(16), nullable=False, comment="本次运行的执行状态"),
        sa.Column("error", JSONB(), comment="面向用户的失败或中断信息"),
        sa.Column("started_at", timestamp, nullable=False, comment="运行开始时间"),
        sa.Column("deadline_at", timestamp, nullable=False, comment="超过此时间可回收未完成的运行"),
        sa.Column("finished_at", timestamp, comment="运行进入终态的时间"),
        sa.CheckConstraint("position >= 1"),
        sa.CheckConstraint("status IN ('running','completed','failed','stopped','interrupted')"),
        sa.UniqueConstraint("conversation_id", "position"),
    )
    op.create_index(
        "uq_museum_agent_runs_running",
        "museum_agent_runs",
        ["conversation_id"],
        unique=True,
        postgresql_where=sa.text("status = 'running'"),
    )
    op.create_table(
        "museum_agent_stream_chunks",
        sa.Column("run_id", sa.Uuid(), primary_key=True, comment="所属问答运行标识"),
        sa.Column(
            "seq", sa.BigInteger(), primary_key=True, comment="本次运行内从 1 递增的批次序号"
        ),
        sa.Column(
            "payload", JSONB(), nullable=False, comment="按发送顺序暂存的一批 AI SDK UIMessageChunk"
        ),
        sa.Column("created_at", timestamp, nullable=False, comment="流式批次入库时间"),
        sa.CheckConstraint("seq >= 1"),
    )
    op.create_table(
        "museum_agent_messages",
        sa.Column(
            "id",
            sa.Uuid(),
            primary_key=True,
            server_default=sa.text("uuidv7()"),
            comment="原始消息 UUIDv7",
        ),
        sa.Column("conversation_id", sa.Uuid(), nullable=False, comment="所属问答会话标识"),
        sa.Column("run_id", sa.Uuid(), nullable=False, comment="产生消息的运行标识"),
        sa.Column(
            "seq", sa.BigInteger(), nullable=False, comment="会话内从 1 开始跨运行递增的消息序号"
        ),
        sa.Column(
            "payload",
            JSONB(),
            nullable=False,
            comment="单条 Pydantic AI ModelRequest 或 ModelResponse，写入后不可变",
        ),
        sa.Column("created_at", timestamp, nullable=False, comment="消息入库时间"),
        sa.CheckConstraint("seq >= 1"),
        sa.UniqueConstraint("conversation_id", "seq"),
    )
    op.create_index("ix_museum_agent_messages_run", "museum_agent_messages", ["run_id", "seq"])
    op.create_table(
        "museum_agent_checkpoints",
        sa.Column(
            "id",
            sa.Uuid(),
            primary_key=True,
            server_default=sa.text("uuidv7()"),
            comment="压缩检查点 UUIDv7",
        ),
        sa.Column("conversation_id", sa.Uuid(), nullable=False, comment="所属问答会话标识"),
        sa.Column(
            "triggered_at_seq",
            sa.BigInteger(),
            nullable=False,
            comment="触发压缩时最后一条原始消息序号",
        ),
        sa.Column(
            "covered_through_seq",
            sa.BigInteger(),
            nullable=False,
            comment="累计摘要覆盖到的原始消息序号，含该条",
        ),
        sa.Column("summary", JSONB(), nullable=False, comment="累计上下文摘要，独立于原始消息"),
        sa.Column("created_at", timestamp, nullable=False, comment="检查点创建时间"),
        sa.CheckConstraint("covered_through_seq <= triggered_at_seq"),
        sa.ForeignKeyConstraint(
            ["conversation_id", "covered_through_seq"],
            ["museum_agent_messages.conversation_id", "museum_agent_messages.seq"],
        ),
        sa.ForeignKeyConstraint(
            ["conversation_id", "triggered_at_seq"],
            ["museum_agent_messages.conversation_id", "museum_agent_messages.seq"],
        ),
    )
    op.create_index(
        "ix_museum_agent_checkpoints_coverage",
        "museum_agent_checkpoints",
        ["conversation_id", "covered_through_seq"],
    )


def downgrade() -> None:
    op.drop_table("museum_agent_checkpoints")
    op.drop_table("museum_agent_messages")
    op.drop_table("museum_agent_stream_chunks")
    op.drop_table("museum_agent_runs")
    op.drop_table("museum_agent_conversations")
    op.drop_table("museum_video_segments")
    op.drop_table("museum_analysis_jobs")
    op.drop_table("museum_videos")
    op.drop_table("museum_accounts")
    # vector 是数据库级扩展，可能供同一库内的其他 schema 使用。
