-- Deleting bookings looks for their ratings. Without this it reads all of them for every booking.
CREATE INDEX "Rating_transactionId_idx" ON "Rating"("transactionId");
