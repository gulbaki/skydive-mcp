SWIFTC = swiftc -target arm64-apple-macosx14.0 -module-cache-path .build/cache

.build/skydive: main.swift Policy.swift Submission.swift Startup.swift
	mkdir -p .build
	$(SWIFTC) $^ -o $@

.PHONY: test smoke
test: .build/skydive
	$(SWIFTC) Policy.swift Tests/PolicyTests.swift -o .build/tests
	.build/tests
	.build/skydive invalid | grep -q invalid_command

smoke: .build/skydive
	.build/skydive status
