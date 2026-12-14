-- Couple Chat schema (Neon Postgres). Safe to run multiple times.

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE,
  display_name  TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  avatar_url    TEXT,
  last_seen     TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS conversations (
  id         SERIAL PRIMARY KEY,
  is_direct  BOOLEAN NOT NULL DEFAULT TRUE,
  direct_key TEXT UNIQUE,              -- "minId:maxId" for 1-to-1 chats
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS conversation_members (
  conversation_id      INT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id              INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_message_id INT NOT NULL DEFAULT 0,
  joined_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);
CREATE INDEX IF NOT EXISTS conversation_members_user_idx ON conversation_members(user_id);

CREATE TABLE IF NOT EXISTS messages (
  id              SERIAL PRIMARY KEY,
  conversation_id INT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id       INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type            TEXT NOT NULL CHECK (type IN ('text','image','video','audio','snap')),
  body            TEXT,
  media_meta      JSONB,
  reply_to_id     INT REFERENCES messages(id) ON DELETE SET NULL,
  client_id       TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS messages_conv_id_idx ON messages(conversation_id, id DESC);

CREATE TABLE IF NOT EXISTS message_reactions (
  message_id INT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji      TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);

CREATE TABLE IF NOT EXISTS snaps (
  message_id    INT PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
  public_id     TEXT NOT NULL,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('image','video')),
  view_seconds  INT,                    -- NULL = no limit
  allow_replay  BOOLEAN NOT NULL DEFAULT FALSE,
  view_count    INT NOT NULL DEFAULT 0,
  opened_at     TIMESTAMPTZ,
  media_deleted BOOLEAN NOT NULL DEFAULT FALSE
);

-- v2: "save in chat" for snaps
ALTER TABLE snaps ADD COLUMN IF NOT EXISTS saved_at TIMESTAMPTZ;
ALTER TABLE snaps ADD COLUMN IF NOT EXISTS saved_by INT REFERENCES users(id) ON DELETE SET NULL;
