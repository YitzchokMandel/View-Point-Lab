import { blob, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

const date = (name: string) => integer(name, { mode: "timestamp_ms" });

// ---- Accounts and sessions (used by Better Auth) ----

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  phone: text("phone"),
  // Stored in lower case, so uniqueness ignores capitals.
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  username: text("username").unique(),
  displayUsername: text("display_username"),
  image: text("image"),
  /** A setting: true if due dates can also have a time. */
  dueTimes: integer("due_times", { mode: "boolean" }).notNull().default(false),
  createdAt: date("created_at").notNull(),
  updatedAt: date("updated_at").notNull(),
});

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    expiresAt: date("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: date("created_at").notNull(),
    updatedAt: date("updated_at").notNull(),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: date("access_token_expires_at"),
    refreshTokenExpiresAt: date("refresh_token_expires_at"),
    scope: text("scope"),
    /** A one-way hash, never the password itself. */
    password: text("password"),
    createdAt: date("created_at").notNull(),
    updatedAt: date("updated_at").notNull(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: date("expires_at").notNull(),
    createdAt: date("created_at").notNull(),
    updatedAt: date("updated_at").notNull(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

export const rateLimit = sqliteTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: integer("last_request").notNull(),
});

// ---- Boards. Each one belongs to exactly one person. ----

export const board = sqliteTable(
  "board",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** A photo from src/config/covers.ts. An uploaded picture is used instead if there is one. */
    cover: text("cover"),
    icon: text("icon"),
    // What the owner lets editors do. See src/config/roles.ts.
    deleteCards: integer("editors_delete_cards", { mode: "boolean" }).notNull().default(false),
    manageLists: integer("editors_manage_lists", { mode: "boolean" }).notNull().default(false),
    manageLabels: integer("editors_manage_labels", { mode: "boolean" }).notNull().default(false),
    changeLook: integer("editors_change_look", { mode: "boolean" }).notNull().default(false),
    createdAt: date("created_at").notNull(),
  },
  (t) => [index("board_user_idx").on(t.userId)],
);

/** A column on a board, such as "To do". */
export const list = sqliteTable(
  "list",
  {
    id: text("id").primaryKey(),
    boardId: text("board_id")
      .notNull()
      .references(() => board.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    icon: text("icon"),
    /** Lowest first. */
    position: integer("position").notNull(),
  },
  (t) => [index("list_board_idx").on(t.boardId)],
);

export const card = sqliteTable(
  "card",
  {
    id: text("id").primaryKey(),
    listId: text("list_id")
      .notNull()
      .references(() => list.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    sticker: text("sticker"),
    description: text("description"),
    /** Like 2027-01-05, by the person's own calendar. */
    dueDate: text("due_date"),
    /** Like 15:00, by the person's own clock. Only used with a date. */
    dueTime: text("due_time"),
    /** Lowest first. */
    position: integer("position").notNull(),
    /** Goes up when the details or the list change, to notice two people editing at once. */
    version: integer("version").notNull().default(1),
    changedBy: text("changed_by").references(() => user.id, { onDelete: "set null" }),
    changedAt: date("changed_at"),
  },
  (t) => [index("card_list_idx").on(t.listId)],
);

/** Each board has its own labels, and a card can have several. */
export const label = sqliteTable(
  "label",
  {
    id: text("id").primaryKey(),
    boardId: text("board_id")
      .notNull()
      .references(() => board.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull(),
  },
  (t) => [index("label_board_idx").on(t.boardId)],
);

export const cardLabel = sqliteTable(
  "card_label",
  {
    cardId: text("card_id")
      .notNull()
      .references(() => card.id, { onDelete: "cascade" }),
    labelId: text("label_id")
      .notNull()
      .references(() => label.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.cardId, t.labelId] }), index("card_label_label_idx").on(t.labelId)],
);

export const checklistItem = sqliteTable(
  "checklist_item",
  {
    id: text("id").primaryKey(),
    cardId: text("card_id")
      .notNull()
      .references(() => card.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    done: integer("done", { mode: "boolean" }).notNull().default(false),
    /** Lowest first. */
    position: integer("position").notNull(),
  },
  (t) => [index("checklist_item_card_idx").on(t.cardId)],
);

/** Who a card is assigned to. Someone who loses access to the board stays here, but isn't shown. */
export const cardMember = sqliteTable(
  "card_member",
  {
    cardId: text("card_id")
      .notNull()
      .references(() => card.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.cardId, t.userId] }), index("card_member_user_idx").on(t.userId)],
);

export const comment = sqliteTable(
  "comment",
  {
    id: text("id").primaryKey(),
    cardId: text("card_id")
      .notNull()
      .references(() => card.id, { onDelete: "cascade" }),
    /** Null once the author's account is deleted. */
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    text: text("text").notNull(),
    createdAt: date("created_at").notNull(),
  },
  (t) => [index("comment_card_idx").on(t.cardId), index("comment_user_idx").on(t.userId)],
);

/** Uploaded pictures. Kept here so deleting a card or board deletes its pictures too. */
export const image = sqliteTable(
  "image",
  {
    id: text("id").primaryKey(),
    boardId: text("board_id")
      .notNull()
      .references(() => board.id, { onDelete: "cascade" }),
    /** Null for the board's own cover. */
    cardId: text("card_id")
      .unique()
      .references(() => card.id, { onDelete: "cascade" }),
    /** Always WebP: see src/lib/images.ts. */
    data: blob("data", { mode: "buffer" }).notNull(),
    createdAt: date("created_at").notNull(),
  },
  (t) => [index("image_board_idx").on(t.boardId)],
);

// ---- Sharing. What each role may do is decided in src/lib/board-access.ts. ----

/** Everyone a board is shared with, editors included. */export const boardViewer = sqliteTable(
  "board_viewer",
  {
    boardId: text("board_id")
      .notNull()
      .references(() => board.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["viewer", "editor"] }).notNull().default("viewer"),
    createdAt: date("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.boardId, t.userId] }), index("board_viewer_user_idx").on(t.userId)],
);

/** Recent changes, for pop-ups on shared boards. Deleted after a day. */
export const boardChange = sqliteTable(
  "board_change",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    boardId: text("board_id")
      .notNull()
      .references(() => board.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    createdAt: date("created_at").notNull(),
  },
  (t) => [index("board_change_board_idx").on(t.boardId, t.id), index("board_change_date_idx").on(t.createdAt)],
);

/** Someone asking to see another person's boards. Approving it deletes it. */
export const accessRequest = sqliteTable(
  "access_request",
  {
    fromId: text("from_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    toId: text("to_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    message: text("message"),
    role: text("role", { enum: ["viewer", "editor"] }).notNull().default("viewer"),
    status: text("status", { enum: ["waiting", "declined"] }).notNull(),
    createdAt: date("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.fromId, t.toId] }), index("access_request_to_idx").on(t.toId)],
);

export const block = sqliteTable(
  "block",
  {
    blockerId: text("blocker_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    blockedId: text("blocked_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: date("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.blockerId, t.blockedId] }), index("block_blocked_idx").on(t.blockedId)],
);

// ---- Payments. Card details are never stored here, only Stripe's IDs. ----

export const billingCustomer = sqliteTable("billing_customer", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  stripeCustomerId: text("stripe_customer_id").notNull().unique(),
});

export const subscription = sqliteTable(
  "subscription",
  {
    /** Stripe subscription ID. */
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    plan: text("plan").notNull(),
    status: text("status").notNull(),
    currentPeriodEnd: date("current_period_end"),
    /** Set when the customer has cancelled but still has paid time left. */
    cancelAt: date("cancel_at"),
  },
  (t) => [index("subscription_user_idx").on(t.userId)],
);

export const purchase = sqliteTable(
  "purchase",
  {
    /** Stripe Checkout session ID. */
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    plan: text("plan").notNull(),
    paymentIntentId: text("payment_intent_id").unique(),
    /** Null means lifetime access. */
    expiresAt: date("expires_at"),
    refunded: integer("refunded", { mode: "boolean" }).notNull().default(false),
    createdAt: date("created_at").notNull(),
  },
  (t) => [index("purchase_user_idx").on(t.userId)],
);

/** Remembers handled Stripe messages, so a repeated one changes nothing. */
export const stripeEvent = sqliteTable("stripe_event", {
  id: text("id").primaryKey(),
  processedAt: date("processed_at").notNull(),
});
