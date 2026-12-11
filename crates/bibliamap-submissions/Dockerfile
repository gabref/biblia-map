# Build context is the repository root (the workspace needs every member):
#   docker build -t ghcr.io/gabref/bibliamap-submissions:latest -f crates/bibliamap-submissions/Dockerfile .
# The builder tag matches rust-toolchain.toml (1.100.0).
FROM rust:1.100-bookworm AS build
WORKDIR /src

# Explicit, cached step: installs the toolchain pinned by rust-toolchain.toml.
COPY rust-toolchain.toml ./
RUN rustup show

COPY Cargo.toml Cargo.lock rustfmt.toml ./
COPY crates ./crates
COPY docs/timeline/chronology-guide.md ./docs/timeline/
RUN cargo build --release --locked -p bibliamap-submissions
RUN mkdir /data

# Same glibc line as the builder (bookworm). No shell in this image.
FROM gcr.io/distroless/cc-debian12:nonroot
COPY --from=build /src/target/release/bibliamap-submissions /usr/local/bin/bibliamap-submissions
COPY --from=build --chown=65532:65532 /data /data
USER nonroot
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --retries=3 --start-period=10s --start-interval=1s CMD ["/usr/local/bin/bibliamap-submissions", "--health"]
ENTRYPOINT ["/usr/local/bin/bibliamap-submissions"]
CMD ["serve"]
