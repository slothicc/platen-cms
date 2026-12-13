FROM rust:1-trixie

RUN cargo install watchexec-cli --locked \
    && rm -rf /usr/local/cargo/registry /usr/local/cargo/git

# Linux build output stays out of the host's target/ directory, which holds macOS binaries...
ENV CARGO_TARGET_DIR=/target

COPY start.sh /usr/local/bin/start-app

WORKDIR /app

EXPOSE 8000

CMD ["watchexec", "--restart", "--stop-timeout", "25s", "--debounce", "300ms", \
     "--watch", "src", "--watch", "database", "--watch", "Cargo.toml", "--watch", "Cargo.lock", "--watch", ".env", "--watch", "resources/blocks.manifest.json", \
     "--", "start-app"]
