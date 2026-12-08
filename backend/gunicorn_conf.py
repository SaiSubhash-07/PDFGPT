import os

bind = f"0.0.0.0:{os.getenv('PORT', '8000')}"
# Single worker prevents duplicate ~750MB embedding memory footprints and concurrent FAISS file races
workers = int(os.getenv("WEB_CONCURRENCY", "1"))
worker_class = "uvicorn.workers.UvicornWorker"
forwarded_allow_ips = "*"
timeout = 120
graceful_timeout = 30
keepalive = 5
accesslog = "-"
errorlog = "-"
loglevel = "info"
