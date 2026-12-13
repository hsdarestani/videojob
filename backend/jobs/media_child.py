"""Small exec wrapper. Never import Django or accept shell command strings."""

import os
import resource
import sys


def ceiling(kind, value):
    hard = resource.getrlimit(kind)[1]
    limit = min(value, hard) if hard != resource.RLIM_INFINITY else value
    resource.setrlimit(kind, (limit, limit))


if __name__ == "__main__":
    seconds = int(sys.argv[1])
    ceiling(resource.RLIMIT_CORE, 0)
    ceiling(resource.RLIMIT_CPU, seconds)
    ceiling(resource.RLIMIT_FSIZE, 4 * 1024**2)
    ceiling(resource.RLIMIT_NOFILE, 64)
    ceiling(resource.RLIMIT_AS, 768 * 1024**2)
    os.umask(0o077)
    os.nice(10)
    os.execvp(sys.argv[2], sys.argv[2:])
