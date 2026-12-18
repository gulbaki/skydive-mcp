SWIFTC ?= swiftc
TARGET ?= $(shell uname -m)-apple-macosx14.0
SWIFTFLAGS ?= -target $(TARGET) -module-cache-path .build/cache

.build/skydive: main.swift Policy.swift Submission.swift Startup.swift LocalState.swift
	mkdir -p .build
	$(SWIFTC) $(SWIFTFLAGS) $^ -o $@

.build/policy-tests: Policy.swift Tests/PolicyTests.swift
	mkdir -p .build
	$(SWIFTC) $(SWIFTFLAGS) $^ -o $@

.build/native-harness: Policy.swift LocalState.swift Tests/NativeHarness.swift
	mkdir -p .build
	$(SWIFTC) $(SWIFTFLAGS) $^ -o $@

.PHONY: test test-policy test-native smoke
test-policy: .build/policy-tests
	.build/policy-tests

test-native: .build/native-harness
	node --test Tests/native.mjs

test: .build/skydive test-policy test-native
	.build/skydive invalid | grep -q invalid_command

smoke: .build/skydive
	.build/skydive status
