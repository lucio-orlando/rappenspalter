# 8. The server cannot open its own backups

## The problem

The server makes a backup every day. Whoever breaks in should not find years of them, ready to read.

## The decision

Backups are encrypted with [age](https://age-encryption.org) for a public key. The setup writes the private key into a file and says to move it to a password manager. Every backup is read through completely while it is made, before it counts. The app reports one that is late.

## What else was possible

- **Encrypting with a password on the server.** The key would lie next to the files.
- **Only encrypting the disk.** Helps against theft of the machine, not against somebody who is logged in on it.

## The price

Until somebody moves the key away, it lies on the server like any other file. Whoever loses the key has lost the backups. No one can help then. The guide says so more than once.
