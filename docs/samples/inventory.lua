#!lua name=inventory
redis.register_function("ping_inventory", function(keys, args) return "ready" end)
