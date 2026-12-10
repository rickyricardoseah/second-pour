CREATE TABLE vision_allowance (
  day TEXT PRIMARY KEY,
  requests INTEGER NOT NULL CHECK (requests > 0)
);
