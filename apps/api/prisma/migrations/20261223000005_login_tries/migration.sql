-- Wrong logins are remembered over a restart. The key is scrambled, because people mistype passwords into the email field.
CREATE TABLE "LoginTries" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "last" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "LoginTries_pkey" PRIMARY KEY ("key")
);
