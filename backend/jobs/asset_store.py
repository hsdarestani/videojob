"""Keep source and derived objects in the same private Django Storage backend."""

from django.http import Http404


def derivative(pk, name):
    return f"hls/{pk}/{name}"


def open_private(storage, key):
    try:
        return storage.open(key, "rb")
    except FileNotFoundError as e:
        raise Http404 from e


def delete_files(pk, name, storage):
    if name:
        storage.delete(name)
    prefix = derivative(pk, "")
    try:
        _, names = storage.listdir(prefix)
    except FileNotFoundError:
        return
    for item in names:
        storage.delete(prefix + item)
