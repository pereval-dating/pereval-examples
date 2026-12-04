// Command sandbox simulates two platforms with dedicated sandbox keys.
package main

import (
	"context"
	"fmt"
	"github.com/google/uuid"
	"github.com/pereval-dating/pereval-go"
	"log"
	"os"
	"time"
)

func member(name, gender string) *pereval.Member {
	now := time.Now().UTC()
	lat, lon := 55.7558, 37.6173
	return &pereval.Member{DisplayName: name, Gender: gender, BirthYear: now.Year() - 31, AgeMin: 25, AgeMax: 40,
		Languages: []string{"en"}, City: pereval.City{Name: "Moscow", Country: "RU", Lat: &lat, Lon: &lon},
		Consent: pereval.Consent{Network: true, GivenAt: now, TextVersion: "2026-10-24"},
		Photos:  []string{"https://example.com/" + name + ".jpg"}}
}

func run() (err error) {
	ctx := context.Background()
	origin := os.Getenv("PEREVAL_ORIGIN")
	if origin == "" {
		origin = "https://api.pereval.dating"
	}
	if os.Getenv("PARTNER_A") == os.Getenv("PARTNER_B") {
		return fmt.Errorf("set two different sandbox keys")
	}
	a, err := pereval.New(origin, os.Getenv("PARTNER_A"))
	if err != nil {
		return err
	}
	b, err := pereval.New(origin, os.Getenv("PARTNER_B"))
	if err != nil {
		return err
	}
	for _, c := range []*pereval.Client{a, b} {
		caps, e := c.Capabilities.Get(ctx)
		if e != nil {
			return e
		}
		if caps.Mode != "sandbox" {
			return fmt.Errorf("expected sandbox mode")
		}
	}
	cleanup := func(c *pereval.Client, id string) {
		if e := c.Members.Remove(ctx, id, "account_deleted"); e != nil {
			log.Println("cleanup failed", id, e)
			if err == nil {
				err = e
			}
		}
	}
	alice, bob := uuid.NewString(), uuid.NewString()
	x, err := a.Members.Upsert(ctx, alice, member("Alice", "female"))
	if err != nil {
		return err
	}
	defer cleanup(a, alice)
	y, err := b.Members.Upsert(ctx, bob, member("Bob", "male"))
	if err != nil {
		return err
	}
	defer cleanup(b, bob)
	page, err := a.Feed.List(ctx, alice, pereval.FeedParams{})
	if err != nil {
		return err
	}
	found := false
	for _, p := range page.Items {
		if p.NetworkID == y.NetworkID {
			found = true
			break
		}
	}
	if !found {
		return fmt.Errorf("Bob was not on the first page of Alice's feed")
	}
	_, err = a.Likes.Create(ctx, pereval.LikeRequest{From: alice, To: y.NetworkID, ActionRef: uuid.NewString()})
	if err != nil {
		return err
	}
	match, err := b.Likes.Create(ctx, pereval.LikeRequest{From: bob, To: x.NetworkID, ActionRef: uuid.NewString()})
	if err != nil {
		return err
	}
	if !match.Matched {
		return fmt.Errorf("no mutual match")
	}
	msg, err := b.Messages.Send(ctx, pereval.SendRequest{MatchID: match.MatchID, From: bob, Text: "Hello!", ClientMessageID: uuid.NewString()})
	if err != nil {
		return err
	}
	messages, err := a.Messages.List(ctx, match.MatchID, alice, "", 10)
	if err != nil {
		return err
	}
	for _, m := range messages {
		if m.ID == msg.ID && m.Text == "Hello!" {
			fmt.Println("Alice found Bob. Both liked each other. Alice received:", m.Text)
			return nil
		}
	}
	return fmt.Errorf("message not found")
}
func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}
