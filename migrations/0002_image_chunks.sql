-- Each part contains independently encoded base64. Keeping parts small avoids
-- D1's 2 MB per-row limit even for multi-megabyte prescriptions.
CREATE TABLE IF NOT EXISTS image_chunks (
	image_key TEXT NOT NULL,
	part INTEGER NOT NULL CHECK (part >= 0),
	base64_data TEXT NOT NULL,
	PRIMARY KEY (image_key, part)
);
