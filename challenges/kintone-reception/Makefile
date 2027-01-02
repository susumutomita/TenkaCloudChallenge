.DEFAULT_GOAL := check
.PHONY: check destroy package

check:
	python3 -m unittest discover -s test
	python3 tools/build.py --check

package:
	python3 -m tools.package

# No target accepts account, bucket, destination, executable or SDK parameters.
destroy:
ifeq ($(REHEARSAL),1)
	python3 -m test.organizer
else
	@echo 'STOP. No verified organizer binding. No deletion. See infra/README.md.' >&2
	@exit 1
endif
