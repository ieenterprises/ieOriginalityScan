FROM ollama/ollama:latest
ENV OLLAMA_HOST=0.0.0.0:11434
EXPOSE 11434
# Start Ollama daemon, wait until ready, pull OLLAMA_MODEL once onto persistent disk, and stay running.
ENTRYPOINT ["/bin/sh", "-c", "ollama serve & pid=$!; until ollama list >/dev/null 2>&1; do sleep 1; done; model=${OLLAMA_MODEL:-qwen2.5:1.5b}; ollama list | grep -Fq \"$model\" || ollama pull \"$model\"; wait $pid"]
