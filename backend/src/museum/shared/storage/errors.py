class ObjectNotFoundError(Exception):
    """指定的对象不存在。"""


class StorageUnavailableError(Exception):
    """存储服务未能完成操作。"""


class InvalidPartsError(Exception):
    """分片清单不再匹配存储端状态。"""
